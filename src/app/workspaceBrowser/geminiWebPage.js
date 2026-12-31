// Runs inside the dedicated Gemini tab in the workspace browser profile.
(async ({ action, freshChat, conversation, mode, effort, data, mime, name }) => {
    const login = '请先在 Atelier 内置浏览器登录 Gemini，再回到画布。';
    const isAuthBounce = origin => /^https:\/\/(?:accounts|consent|myaccount)\.google\.com$/i.test(origin || '');
    if (action === 'ready') {
        if (location.href === 'about:blank') return { waiting: true, stage: 'blank' };
        if (isAuthBounce(location.origin)) {
            const interactive = !!document.querySelector('input[type="email"],input[type="password"],[data-identifier]');
            return { waiting: true, stage: interactive ? 'auth-interactive' : 'auth-redirect' };
        }
    }
    if (location.origin !== 'https://gemini.google.com') return { error: login };
    const find = selector => document.querySelector(selector);
    const all = selector => [...document.querySelectorAll(selector)];
    const visible = el => el && el.getBoundingClientRect().width > 0;
    const until = async get => {
        for (let i = 0; i < 35; i++) {
            const result = get();
            if (result) return result;
            await new Promise(resolve => setTimeout(resolve, 70));
        }
    };
    const editor = find('rich-textarea [contenteditable="true"], .ql-editor[role="textbox"]');
    const trigger = find('[data-test-id="bard-mode-menu-button"]');
    const rows = () => all('[data-test-id^="bard-mode-option-"]').filter(visible);
    const closeMenu = async () => {
        for (let i = 0; i < 3; i++) {
            const backdrop = all('.cdk-overlay-backdrop').filter(visible).at(-1);
            if (!backdrop) break;
            backdrop.click();
            await until(() => !backdrop.isConnected || !visible(backdrop));
        }
    };
    const showMenu = async () => {
        if (!rows().length) await closeMenu();
        for (let i = 0; i < 3 && !rows().length; i++) {
            trigger?.click();
            await until(() => rows().length);
        }
        if (!rows().length) throw Error('无法读取 Gemini 的模型菜单。');
    };
    const modelOf = row => {
        const slug = /\b(hydrogen|neon|carbon)\b/i.exec(row.innerText)?.[1];
        return slug?.toLowerCase() || (/^(自动|自動|auto(?:matic)?)$/i.test(row.querySelector('.label')?.textContent.trim()) ? 'auto' : '');
    };
    const locked = row => row.matches('[aria-disabled="true"],[disabled],[data-test-id*="upsell" i]') ||
        !!row.querySelector('[fonticon="lock"],[data-mat-icon-name="lock"]');
    const checked = row => row?.getAttribute('aria-checked') === 'true';
    const sendButton = () => all('button.send-button,button[aria-label="发送"],button[aria-label="Send message"]').find(visible);
    const textOf = el => (el?.innerText || '').replace(/\r\n/g, '\n').trim();
    const form = editor?.closest('input-area-v2,input-area,form');
    const previews = () => [...(form?.querySelectorAll('uploader-file-preview') || [])];
    const isHome = path => /^\/(?:u\/\d+\/)?app\/?$/.test(path);
    const state = window.__atelierGeminiDraft;
    try {
        if (action === 'ready') {
            const account = find('a[href*="SignOutOptions"],a[href*="accounts.google.com/SignOut"],[aria-label*="Google 账号"],[aria-label*="Google 帳戶"],[aria-label*="Google Account"]');
            const signIn = find('a[href*="ServiceLogin"],a[data-test-id="sign-in-button"],button[data-test-id="sign-in-button"]');
            if (signIn && !account) return { waiting: true, stage: 'sign-in' };
            if (!editor || !trigger || !account) return { waiting: true, stage: !account ? 'no-account' : !editor ? 'no-editor' : 'no-model-trigger' };
            if (conversation) {
                const first = find('user-query .query-text');
                if (!first) return { waiting: true };
                const normalize = value => value.replace(/\s+/g, ' ').trim();
                if (location.pathname !== new URL(conversation.url).pathname || !normalize(textOf(first)).endsWith(normalize(conversation.prompt))) {
                    return { error: 'Gemini 原对话与这条视频任务不一致。' };
                }
                window.__atelierGeminiDraft = { prompt: conversation.prompt, submitted: true };
                return { ok: true };
            }
            if (!freshChat) return { ok: true };
            const needsReset = !isHome(location.pathname) || !!find('user-query,model-response') || !!textOf(editor) ||
                previews().length > 0 || all('input-companion-chip button').length > 0;
            if (needsReset && !window.__atelierGeminiNewChat) {
                const accountHome = location.pathname.match(/^\/(?:u\/\d+\/)?app\b/)?.[0];
                const link = all('a[href]').find(el => el.origin === location.origin && el.pathname.replace(/\/$/, '') === accountHome &&
                    /发起新对话|新对话|new chat/i.test(el.ariaLabel || el.innerText));
                if (link) {
                    window.__atelierGeminiNewChat = true;
                    link.click();
                    return { waiting: true };
                }
            }
            if (!isHome(location.pathname) || find('user-query,model-response')) return { waiting: true };
            if (previews().length) {
                for (const item of previews()) {
                    const remove = item.querySelector('button[aria-label="关闭附件"],button[aria-label*="remove" i]');
                    if (!remove) return { error: 'Gemini 新对话中有未能清除的旧附件。' };
                    remove.click();
                }
                return { waiting: true };
            }
            window.__atelierGeminiDraft = { prompt: '', parts: [], files: [], fileCount: 0, submitted: false };
            return { ok: true };
        }
        if (!state && action !== 'catalog') return { error: 'Gemini 页面已重新加载，请检查网页对话记录。' };
        if (action === 'catalog' || action === 'model') {
            await showMenu();
            if (action === 'catalog') return { models: Object.fromEntries(rows().map(row => [modelOf(row), !locked(row)]).filter(([key]) => key)) };
            const row = rows().find(row => modelOf(row) === mode);
            if (!row || locked(row)) return { error: '当前 Gemini 账号未开放所选模型。' };
            if (!checked(row)) {
                row.click();
                if (!await until(() => !rows().length)) return { error: 'Gemini 未确认模型切换。' };
                await showMenu();
                if (!checked(rows().find(item => modelOf(item) === mode))) return { error: 'Gemini 未选中指定模型。' };
            }
            if (mode === 'auto') await closeMenu();
            return { ok: true };
        }
        if (action === 'effort') {
            const labels = { low: /^(低|low)$/i, medium: /^(中|medium)$/i, high: /^(高|high)$/i };
            const submenuOf = () => find('[value="thinking_level"]');
            const option = () => all('[role="menuitemradio"]').find(row => !row.hasAttribute('data-test-id') &&
                labels[effort]?.test(row.querySelector('.label')?.textContent.trim()));
            const openEffortSubmenu = async () => {
                await showMenu();
                const sub = submenuOf();
                if (!visible(sub) || locked(sub)) return null;
                if (!visible(option())) {
                    sub.click();
                    await until(() => visible(option()));
                }
                return sub;
            };
            const submenu = await openEffortSubmenu();
            if (!submenu) return { error: '当前 Gemini 模型未开放思考等级。' };
            const initial = option();
            if (!checked(initial)) {
                if (!initial || locked(initial)) return { error: '当前 Gemini 账号未开放所选思考等级。' };
                initial.click();
                await until(() => !rows().length || checked(option()));
                if (!checked(option())) {
                    const reopened = await openEffortSubmenu();
                    if (!reopened || !checked(option())) return { error: 'Gemini 未确认思考等级。' };
                }
            }
            await closeMenu();
            return { ok: true };
        }
        if (action === 'prompt') { state.prompt += data; return { ok: true }; }
        if (action === 'chunk') { state.parts.push(Uint8Array.from(atob(data), c => c.charCodeAt(0))); return { ok: true }; }
        if (action === 'file') {
            state.files.push(new File(state.parts, name, { type: mime }));
            state.fileCount++;
            state.parts = [];
            return { ok: true };
        }
        if (action === 'fill') {
            if (previews().length) return { error: 'Gemini 草稿已有其他附件，本次未发送。' };
            if (state.files.length) {
                await closeMenu();
                const tools = all('input-area-v2 button, input-area button, input-container button, button[aria-label]').find(el => /上传和工具|上傳和工具|新增檔案和工具|upload.*tools|add files and tools/i.test(el.ariaLabel || el.title || ''));
                tools?.click();
                const hasAudio = state.files.some(file => file.type.startsWith('audio/'));
                const picker = hasAudio ? 'images-files-uploader input[type="file"]' : 'input[type="file"][accept*="image/*"]';
                const input = await until(() => find(picker));
                if (!input) return { error: 'Gemini 未显示可用的素材上传入口。' };
                const transfer = new DataTransfer();
                state.files.forEach(file => transfer.items.add(file));
                input.files = transfer.files;
                input.dispatchEvent(new Event('change', { bubbles: true }));
                state.files = [];
                await closeMenu();
            }
            editor.focus();
            const range = document.createRange();
            range.selectNodeContents(editor);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            document.execCommand('insertText', false, state.prompt);
            return { ok: true };
        }
        if (action === 'submit') {
            if (state.submitted) return { error: '本次 Gemini 请求已经提交。' };
            const normal = s => s.replace(/\s+/g, ' ').trim();
            if (normal(textOf(editor)) !== normal(state.prompt)) return { error: 'Gemini 输入框与画布提示词不一致。' };
            if (!isHome(location.pathname) || find('user-query,model-response')) return { error: 'Gemini 对话已切换，本次未发送。' };
            const count = previews().length;
            if (count > state.fileCount) return { error: 'Gemini 附件与画布不一致，本次未发送。' };
            if (count < state.fileCount || form?.querySelector('[role="progressbar"],uploader-file-preview [aria-busy="true"]')) return { waiting: true };
            const send = sendButton();
            if (!send || locked(send)) return { waiting: true };
            state.submitted = true;
            send.click();
            return { ok: true };
        }
        if (action === 'receipt' || action === 'result') {
            const warning = all('mat-snack-bar-container,[role="alert"],.error-message').find(el => visible(el) &&
                /出错|错误|失败|上限|稍后再试|error|failed|limit|try again/i.test(textOf(el)));
            if (warning) return { error: textOf(warning) };
        }
        if (action === 'receipt' || action === 'agreeVideoNotice') {
            if (!state.submitted) return { error: '本次 Gemini 草稿尚未发送。' };
            const dialog = all('mat-dialog-container,[role="dialog"],[role="alertdialog"]').find(visible);
            if (!dialog) return { ok: !!find('user-query') };
            const policy = [...dialog.querySelectorAll('a[href]')].find(link =>
                link.origin === 'https://policies.google.com' && link.pathname === '/terms/generative-ai/use-policy');
            const buttons = [...dialog.querySelectorAll('button')].filter(visible);
            const agree = buttons.find(b => /^(同意|我同意|(?:i )?agree)$/i.test(textOf(b)));
            const lines = textOf(dialog).split('\n').map(line => line.trim()).filter(line =>
                line && !buttons.some(b => textOf(b) === line));
            if (!policy || !agree || !/视频|影片|video/i.test(lines.join(' '))) {
                return { error: 'Gemini 网页需要处理其他弹窗：' + lines.join(' ').slice(0, 220) };
            }
            const notice = lines.join('\n') + '\n\n' + policy.href;
            if (state.acceptedNotice === notice) return { waiting: true };
            if (action === 'receipt') return { notice };
            if (data !== notice || locked(agree)) return { error: 'Gemini 视频提醒已更改，请重新确认。' };
            state.acceptedNotice = notice;
            agree.click();
            return { waiting: true };
        }
        if (action === 'result') {
            const response = find('model-response');
            const body = response?.querySelector('message-content .markdown') || response?.querySelector('message-content');
            // Gemini renders clickable source cards inside the answer, including attachment filenames.
            for (const cards of body?.querySelectorAll('sources-carousel-inline') || []) cards.style.display = 'none';
            const text = textOf(body);
            const stop = all('button').some(el => visible(el) && (el.matches('.stop,[data-test-id="stop-button"]') ||
                /停止回答|停止生成|停止回复|stop (?:response|generating)/i.test(el.ariaLabel || '')));
            const idle = body?.getAttribute('aria-busy') === 'false' ||
                !!response?.querySelector('message-actions button,button[data-test-id*="copy"]') ||
                all('input-area-v2 button,input-area button').some(el => visible(el) && /语音输入|voice input|microphone/i.test(el.ariaLabel || ''));
            return { text, done: !!text && !stop && body?.getAttribute('aria-busy') !== 'true' && idle };
        }
        return { error: '未知 Gemini 网页操作。' };
    } catch (error) { return { error: error.message }; }
})
