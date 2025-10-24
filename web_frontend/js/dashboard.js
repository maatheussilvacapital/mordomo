async function initializeDashboardPage() {

    
    let currentUserId = null;
    try {
        const { data: { session }, error } = await _supabase.auth.getSession();
        if (error) throw error;
        if (!session) {
            window.location.href = 'login.html';
            return;
        }

        currentUserId = session.user.id;

        function formatEmailAsName(email) {
            try {
                let namePart = email.split('@')[0];
                namePart = namePart.replace(/[._]/g, ' ');
                return namePart.split(' ')
                               .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                               .join(' ');
            } catch (e) { return email; }
        }
        const userName = formatEmailAsName(session.user.email);
        const welcomeElement = document.getElementById('welcomeMessage');
        if (welcomeElement) {
            welcomeElement.textContent = `Bem-vindo(a), ${userName}!`;
        }
    } catch (error) {
         console.error('Erro ao verificar sessão Supabase:', error);
         window.location.href = 'login.html';
         return;
    }


    
    const socket = io('http://127.0.0.1:5000');
    window.socket = socket;


    
    let userLogins = {};
    const loginManagerModal = document.getElementById('loginManagerModal');
    const loginModalForm = loginManagerModal?.querySelector('.modal-form');
    const loginUsernameInput = document.getElementById('loginUsername');
    const loginPasswordInput = document.getElementById('loginPassword');
    const saveLoginBtn = document.getElementById('saveLoginBtn');
    const removeLoginBtn = document.getElementById('removeLoginBtn');


    async function loadUserLogins() {
         if (!currentUserId) return;
        addLog('Carregando logins salvos do Supabase...', 'SISTEMA');
        try {
            const { data, error } = await _supabase
                .from('site_logins')
                .select('site_name, username, password')
                .eq('user_id', currentUserId);

            if (error) throw error;

            userLogins = data.reduce((acc, login) => {
                acc[login.site_name] = login;
                return acc;
            }, {});

            addLog('Logins carregados com sucesso.', 'SISTEMA', 'success');
        } catch (error) {
             console.error('Erro ao carregar logins:', error);
             addLog(`Erro ao carregar logins: ${error.message || error}`, 'SISTEMA', 'error');
        }
    }


    function updateModalFields() {
        const loginSiteSelectHidden = document.getElementById('loginSiteSelect');
        const loginSiteSelectCustom = document.getElementById('loginSiteSelectCustom');
        const loginUsernameInput = document.getElementById('loginUsername');
        const loginPasswordInput = document.getElementById('loginPassword');

        if (!loginSiteSelectHidden || !loginSiteSelectCustom || !loginUsernameInput || !loginPasswordInput) return;


        const selectedSiteValue = loginSiteSelectHidden.value;


        loginSiteSelectCustom.setAttribute('data-value', selectedSiteValue);


        const login = userLogins[selectedSiteValue];
        loginUsernameInput.value = login ? login.username : '';
        loginPasswordInput.value = login ? login.password : '';


        const triggerSpan = loginSiteSelectCustom.querySelector('.multiselect-trigger span');
        const selectedLi = loginSiteSelectCustom.querySelector(`.multiselect-list li[data-value="${selectedSiteValue}"]`);
        if (triggerSpan) {
            triggerSpan.textContent = selectedLi ? selectedLi.textContent : 'Selecione...';
            if (selectedLi) {
                 triggerSpan.classList.add('has-selection');
            } else {
                 triggerSpan.classList.remove('has-selection');
            }
        }

         loginSiteSelectCustom.querySelectorAll('.multiselect-list li').forEach(li => {
            li.classList.toggle('selected', li.getAttribute('data-value') === selectedSiteValue);
        });
    }

    if (loginModalForm) {

        loginModalForm.addEventListener('submit', async (e) => {
             e.preventDefault();
            if (!currentUserId || !loginUsernameInput || !loginPasswordInput) return;


            const siteName = document.getElementById('loginSiteSelect').value;
            const username = loginUsernameInput.value;
            const password = loginPasswordInput.value;

            if (!siteName || !username || !password) {
                showDialog('error', 'Campos Vazios', 'Preencha todos os campos para salvar.');
                return;
            }

             showDialog('loading', 'Salvando...', `Salvando login para ${siteName}...`);

            try {
                const { error } = await _supabase
                    .from('site_logins')
                    .upsert({
                        user_id: currentUserId,
                        site_name: siteName,
                        username: username,
                        password: password
                    }, {
                        onConflict: 'user_id, site_name'
                    });

                if (error) throw error;

                userLogins[siteName] = { site_name: siteName, username: username, password: password };
                closeModal(loginManagerModal);
                 if (typeof gsap !== 'undefined') {
                    gsap.delayedCall(0.4, () => {
                        showDialog('success', 'Sucesso!', `Login para ${siteName} salvo.`);
                    });
                } else {
                    setTimeout(() => { showDialog('success', 'Sucesso!', `Login para ${siteName} salvo.`); }, 400);
                }

            } catch(error) {
                 console.error('Erro ao salvar:', error);
                 showDialog('error', 'Erro ao Salvar', error.message || error);
            }
        });
    }

    if (removeLoginBtn) {

        removeLoginBtn.addEventListener('click', async () => {
            if (!currentUserId) return;

            const siteName = document.getElementById('loginSiteSelect').value;
            if (!siteName) return;

             if (!userLogins[siteName]) {
                showDialog('error', 'Ops!', `Nenhum login salvo para ${siteName}.`);
                return;
            }

            if (!confirm(`Tem certeza que deseja remover o login para ${siteName}?`)) {
                return;
            }

            showDialog('loading', 'Removendo...', `Removendo login para ${siteName}...`);

            try {
                const { error } = await _supabase
                    .from('site_logins')
                    .delete()
                    .eq('site_name', siteName)
                    .eq('user_id', currentUserId);

                if (error) throw error;

                delete userLogins[siteName];
                updateModalFields();
                closeModal(loginManagerModal);
                 if (typeof gsap !== 'undefined') {
                    gsap.delayedCall(0.4, () => {
                         showDialog('success', 'Removido!', `Login para ${siteName} removido.`);
                    });
                } else {
                    setTimeout(() => { showDialog('success', 'Removido!', `Login para ${siteName} removido.`); }, 400);
                }

            } catch (error) {
                 console.error('Erro ao remover:', error);
                 showDialog('error', 'Erro ao Remover', error.message || error);
            }
        });
    }


    const logConsole = document.getElementById('logConsole');
    let tasksRunning = 0;

    window.addLog = (message, site = 'SISTEMA', level = 'info') => {
        if (!logConsole) return;
        const time = new Date().toLocaleTimeString();
        const logLine = document.createElement('div');
        logLine.classList.add('log-line', `log-${level}`);
        logLine.innerHTML = `
            <span class="log-time">[${time}]</span>
            <span class="log-site">[${site}]</span>
            ${message}
        `;
        logConsole.appendChild(logLine);
        logConsole.scrollTop = logConsole.scrollHeight;
    };


    socket.on('connect', () => {

        addLog('Conectado ao servidor de automação.', 'SISTEMA', 'success');
    });

    socket.on('disconnect', () => {
        console.warn('Desconectado do servidor Flask.');
        addLog('Desconectado do servidor de automação.', 'SISTEMA', 'error');
    });

    socket.on('log_update', (data) => {
        addLog(data.message, data.site, data.level || 'info');

        let wasTaskRunning = tasksRunning > 0;
        if ((data.level === 'success' || data.level === 'error') && data.site !== 'SISTEMA' && tasksRunning > 0) {
             tasksRunning--;
        }

        if (wasTaskRunning && tasksRunning === 0) {
            if (executeAllBtn) executeAllBtn.disabled = false;
            if (addAutomationBtn) addAutomationBtn.disabled = false;

            const consoleTitle = document.querySelector('.log-console-section h3');
            if (consoleTitle) {
                consoleTitle.innerHTML = '<i class="fa-solid fa-terminal"></i> Console de Logs';
            }
            showDialog('success', 'Concluído!', 'Todas as automações foram processadas.');
        }
    });

    socket.on('request_2fa', (data) => {
        addLog(`O site ${data.site} está pedindo o código 2FA.`, 'SISTEMA', 'system');
        openModal(twoFaModal);
    });

    const dialogCancelBtn = document.getElementById('dialogCancelBtn');
    if (dialogCancelBtn) {
        dialogCancelBtn.addEventListener('click', () => {
            if (window.socket) {
                console.log("Solicitando cancelamento das tarefas...");
                addLog("Solicitando cancelamento das tarefas...", "SISTEMA", "system");
                window.socket.emit('cancel_tasks');
            }
        });
    }


    const siteSelect = document.getElementById('siteSelect');
    const addAutomationBtn = document.getElementById('addAutomationBtn');
    const automationGrid = document.getElementById('automationGrid');
    const emptyState = document.getElementById('emptyState');
    const automationCount = document.getElementById('automationCount');

    if (typeof gsap !== 'undefined') {
        gsap.set(".hero-line", { opacity: 0, y: 30 });
        gsap.set(".hero-line-p", { opacity: 0 });

        gsap.timeline({ delay: 0.2 })
            .from('.main-header', {
                opacity: 0,
                y: -50,
                duration: 0.7,
                ease: 'power2.out'
            })
            .from('.hero-badge', {
                opacity: 0,
                scale: 0.8,
                duration: 0.5,
                ease: 'back.out(1.7)'
            }, "-=0.4")
            .to(".hero-line", {
                opacity: 1,
                y: 0,
                duration: 0.7,
                ease: 'power2.out',
                stagger: 0.15
            }, "-=0.3")
            .to(".hero-line-p", {
                opacity: 1,
                duration: 0.7
            }, "-=0.4")
            .from('.add-automation-section', {
                opacity: 0,
                y: 50,
                duration: 0.7,
                ease: 'power2.out'
            }, "-=0.5")
            .from('.automation-config-section', {
                opacity: 0,
                y: 50,
                duration: 0.7,
                ease: 'power2.out'
            }, "-=0.5");
    }


    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            showDialog('loading', 'Saindo...', 'Aguarde...');
            try {
                const { error } = await _supabase.auth.signOut();
                if (error) throw error;
                window.location.href = 'login.html';
            } catch (error) {
                 console.error('Erro ao sair:', error);
                 showDialog('error', 'Erro ao Sair', error.message || error);
            }
        });
    }


    const updateAutomationCount = () => {
        if (!automationGrid || !automationCount || !emptyState) return;
        const count = automationGrid.querySelectorAll('.automation-card').length;
        automationCount.textContent = count;
        emptyState.style.display = count === 0 ? 'block' : 'none';
    };
    
    function toggleFuncaoDateFields(card, selectedTaskType) {
        const padraoFields = card.querySelector('.date-fields-wrapper[data-task-type="padrao"]');
        const ambosFields = card.querySelector('.date-fields-wrapper[data-task-type="ambos"]');

        if (!padraoFields || !ambosFields) return;

        const padraoInputs = padraoFields.querySelectorAll('input[type="date"]');
        const ambosInputs = ambosFields.querySelectorAll('input[type="date"]');

        if (selectedTaskType === 'Ambos') {
            padraoFields.style.display = 'none';
            ambosFields.style.display = 'block';
            padraoInputs.forEach(input => input.required = false);
            ambosInputs.forEach(input => input.required = true);
        } else {
            padraoFields.style.display = 'block';
            ambosFields.style.display = 'none';
            padraoInputs.forEach(input => input.required = true);
            ambosInputs.forEach(input => input.required = false);
        }
    }

    const createAutomationCard = (site) => {
        let fields = '';
        let iconClass = '';
        let siteName = '';


        const createCustomSelectHTML = (fieldName, placeholder, items, required = false, showSearch = true) => {
            const listItems = items.map(item => {

                const value = (typeof item === 'object' && item.value !== undefined) ? item.value : (typeof item === 'object' ? item.desc : item);
                const text = (typeof item === 'object' && item.text !== undefined) ? item.text : (typeof item === 'object' ? item.desc : item);
                const dataValue = value;
                return `<li data-value="${dataValue}" data-text="${text.toLowerCase()}">${text}</li>`;
            }).join('');


            const requiredAttr = required ? 'data-required="true"' : '';

            const searchClass = !showSearch ? 'no-search' : '';

            return `
                <div class="custom-singleselect ${searchClass}" data-field="${fieldName}" data-value="" ${requiredAttr}>
                    <button type="button" class="multiselect-trigger">
                        <span>${placeholder}</span>
                        <i class="fa-solid fa-chevron-down"></i>
                    </button>
                    <div class="multiselect-panel">

                        ${showSearch ? '<input type="text" class="multiselect-search" placeholder="Buscar...">' : ''}
                        <ul class="multiselect-list">${listItems}</ul>
                    </div>
                </div>
            `;
        };


        switch(site) {
            case 'Função':
                siteName = 'Função';
                iconClass = 'fa-solid fa-building-user icon-funcao';
                fields = `
                    <div class="form-group">
                        <label>Tipo de Tarefa</label>

                        ${createCustomSelectHTML('tipo_tarefa', 'Selecione o tipo', [
                            { value: 'RelatorioPrincipal', text: 'Relatório Principal' },
                            { value: 'RelatorioLiquidados', text: 'Relatório de Liquidados' },
                            { value: 'Ambos', text: 'Ambos (Principal + Liquidados)' }
                        ], true, false)}
                    </div>
                    <div class="form-group">
                        <label>Empregador(es)</label>

                        <button type="button" class="multiselect-trigger open-employer-modal-btn" data-field="selected_employers">
                            <span>Nenhum empregador selecionado</span>
                            <i class="fa-solid fa-ellipsis"></i>
                        </button>

                        <input type="hidden" data-field="selected_employers_data" value="[]">
                    </div>
                    
                    <div class="date-fields-wrapper" data-task-type="padrao">
                        <div class="date-group">
                            <div class="form-group"> <label>Data Inicial</label> <input type="date" data-field="data_ini" required> </div>
                            <div class="form-group"> <label>Data Final</label> <input type="date" data-field="data_fim" required> </div>
                        </div>
                    </div>

                    <div class="date-fields-wrapper" data-task-type="ambos" style="display: none;">
                        <div class="date-group">
                            <div class="form-group"> <label>Data Ini. (Principal)</label> <input type="date" data-field="data_ini_principal"> </div>
                            <div class="form-group"> <label>Data Fim. (Principal)</label> <input type="date" data-field="data_fim_principal"> </div>
                        </div>
                        <div class="date-group">
                            <div class="form-group"> <label>Data Ini. (Liquidados)</label> <input type="date" data-field="data_ini_liquidados"> </div>
                            <div class="form-group"> <label>Data Fim. (Liquidados)</label> <input type="date" data-field="data_fim_liquidados"> </div>
                        </div>
                    </div>
                `;
               break;
            case 'Credbase':
                siteName = 'Credbase';
                iconClass = 'fa-solid fa-shield-halved icon-credbase';
                fields = `<div class="form-group"> <label>Convênio</label> ${createCustomSelectHTML('convenio', 'Selecione o convênio', LIST_CREDBASE_CONVENIOS, true)} </div>`;
                break;
            case 'Dig':
                siteName = 'Dig';
                iconClass = 'fa-solid fa-fingerprint icon-dig';
                fields = `<div class="form-group"> <label>Convênio</label> ${createCustomSelectHTML('convenio', 'Selecione o convênio', LIST_DIG_CONVENIOS, true)} </div>`;
                break;
            case 'Front':
                siteName = 'Front';
                iconClass = 'fa-solid fa-desktop icon-front';
                fields = `
                    <div class="form-group"> <label>Convênio (Obrigatório)</label> ${createCustomSelectHTML('convenio', 'Selecione o convênio', LIST_FRONT_CONVENIOS, true)} </div>
                    <div class="form-group"> <label>Consignatária (Opcional)</label> ${createCustomSelectHTML('consignataria', 'Selecione a consignatária', LIST_FRONT_CONSIGNATARIA)} </div>
                    <div class="form-group"> <label>Fundo (Opcional)</label> ${createCustomSelectHTML('fundo', 'Selecione o fundo', LIST_FRONT_FUNDO)} </div>
                `;
                break;
        }

        const card = document.createElement('div');
        card.className = 'automation-card';
        card.setAttribute('data-site', siteName);
        card.innerHTML = `
            <div class="card-header">
                <h5><i class="${iconClass}"></i> ${siteName}</h5>
                <button class="card-remove-btn" aria-label="Remover automação"><i class="fa-solid fa-trash-can"></i></button>
            </div>
            <div class="card-content">${fields}</div>
        `;

        card.querySelector('.card-remove-btn').addEventListener('click', () => {
             function removeAndUpdate() {
                 card.remove();
                 updateAutomationCount();
                 addLog(`Automação ${siteName} removida.`, 'SISTEMA');
            }
            if (typeof gsap !== 'undefined') {
                gsap.to(card, { opacity: 0, height: 0, padding: 0, margin: 0, duration: 0.3, onComplete: removeAndUpdate });
            } else {
                 card.style.transition = 'opacity 0.3s, height 0.3s, padding 0.3s, margin 0.3s';
                 card.style.opacity = '0';
                 card.style.height = '0px';
                 card.style.padding = '0px';
                 card.style.margin = '0px';
                 setTimeout(removeAndUpdate, 300);
            }
        });


        card.querySelectorAll('.custom-singleselect').forEach(initializeCustomSingleSelect);


        const openModalBtn = card.querySelector('.open-employer-modal-btn');
        if(openModalBtn){
            openModalBtn.addEventListener('click', () => {

                openEmployerTagModal(openModalBtn);
            });
        }


        card.querySelectorAll('input[type="text"], input[type="email"], input[type="password"], input[type="date"], select').forEach(el => {
            const formGroup = el.closest('.form-group');
            if (formGroup && formGroup.querySelector('label')) {
                el.addEventListener('focus', () => formGroup.classList.add('is-focused'));
                el.addEventListener('blur', () => formGroup.classList.remove('is-focused'));
            }
        });

        return card;
    };

    if (addAutomationBtn && siteSelect) {
        addAutomationBtn.addEventListener('click', () => {
             const selectedSiteValue = siteSelect.getAttribute('data-value');
             if (!selectedSiteValue) {
                 showDialog('error', 'Ops!', 'Selecione um site antes de adicionar.');
                 const siteSelectTrigger = siteSelect.querySelector('.multiselect-trigger');
                 if (siteSelectTrigger && typeof gsap !== 'undefined') {
                    gsap.fromTo(siteSelectTrigger, { x: -10 }, { x: 10, duration: 0.1, repeat: 3, yoyo: true, clearProps: 'x' });
                 }
                 return;
             }

             const newCard = createAutomationCard(selectedSiteValue);
             if (automationGrid) automationGrid.appendChild(newCard);

             if (typeof gsap !== 'undefined') {
                gsap.from(newCard, {
                    opacity: 0,
                    y: 50,
                    scale: 0.98,
                    duration: 0.5,
                    ease: 'power2.out'
                });
             }

             updateAutomationCount();

             addLog(`Automação ${selectedSiteValue} adicionada.`, 'SISTEMA');

             siteSelect.setAttribute('data-value', '');
             const triggerSpan = siteSelect.querySelector('.multiselect-trigger span');
             if (triggerSpan) {
                triggerSpan.textContent = 'Escolha um site para automação';
                triggerSpan.classList.remove('has-selection');
             }
             siteSelect.querySelectorAll('.multiselect-list li.selected').forEach(li => li.classList.remove('selected'));
        });
    }

    updateAutomationCount();


    const loginManagerBtn = document.getElementById('loginManagerBtn');
    const loginManagerCloseBtn = document.getElementById('loginManagerCloseBtn');

    if (loginManagerBtn && loginManagerModal) {
        loginManagerBtn.addEventListener('click', () => {
            updateModalFields();
            openModal(loginManagerModal);
        });
    }
    if (loginManagerCloseBtn && loginManagerModal) {
        loginManagerCloseBtn.addEventListener('click', () => closeModal(loginManagerModal));
    }


    const twoFaModal = document.getElementById('2faModal');
    const twoFaCloseBtn = document.getElementById('2faCloseBtn');
    const twoFaForm = document.getElementById('2faForm');

    if (twoFaCloseBtn && twoFaModal) {
        twoFaCloseBtn.addEventListener('click', () => closeModal(twoFaModal));
    }

    if (twoFaForm) {
        twoFaForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const codeInput = document.getElementById('2faCode');
            const code = codeInput ? codeInput.value : '';
            if(code && code.length === 6) {
                addLog(`Enviando código 2FA: ${code}`, 'SISTEMA');
                socket.emit('submit_2fa_code', { code: code });
                closeModal(twoFaModal);
                if (codeInput) codeInput.value = '';
            } else {
                 addLog('Código 2FA inválido. Deve ter 6 dígitos.', 'SISTEMA', 'error');
            }
        });
    }


    const executeAllBtn = document.getElementById('executeAllBtn');
    if (executeAllBtn && automationGrid) {
        executeAllBtn.addEventListener('click', () => {
            const cards = automationGrid.querySelectorAll('.automation-card');
            if (cards.length === 0) {
                showDialog('error', 'Nenhuma Automação', 'Adicione pelo menos uma automação antes de executar.');
                return;
            }

            let allLoginsFound = true;
            let formErrors = false;
            const tasksToRun = [];

            cards.forEach((card) => {
                const siteName = card.getAttribute('data-site');

                const siteValue = siteName === 'Função' ? 'Funcao' : siteName;

                const login = userLogins[siteValue];

                if (!login || !login.username || !login.password) {
                    addLog(`Login para '${siteName}' não encontrado. Salve-o no Gerenciador.`, 'SISTEMA', 'error');
                    allLoginsFound = false;
                    return;
                }

                const taskData = {
                    site: siteValue,
                    user: login.username,
                    pass: login.password,
                    tipo_tarefa: 'Padrao'
                };


                card.querySelectorAll('input[data-field][required]').forEach(input => {
                     const field = input.getAttribute('data-field');
                     if (!input.value) {
                         const label = input.closest('.form-group')?.querySelector('label');
                         addLog(`Campo obrigatório '${label?.textContent || field}' para '${siteName}' não preenchido.`, 'SISTEMA', 'error');
                         formErrors = true;
                     } else {
                         taskData[field] = input.value;
                     }
                });

                card.querySelectorAll('input[data-field]:not([required])').forEach(input => {
                     const field = input.getAttribute('data-field');
                     if (input.value) {
                        taskData[field] = input.value;
                     }
                 });


                card.querySelectorAll('.custom-singleselect[data-field]').forEach(select => {
                    const field = select.getAttribute('data-field');
                    const value = select.getAttribute('data-value');
                    const isRequired = select.hasAttribute('data-required');

                    if (field && value) {
                        taskData[field] = value;
                    } else if (isRequired) {
                        const labelElement = select.closest('.form-group')?.querySelector('label');
                        addLog(`Campo obrigatório '${labelElement?.textContent || field}' para '${siteName}' não selecionado.`, 'SISTEMA', 'error');
                        formErrors = true;
                    }
                });


                const employerHiddenInput = card.querySelector('input[type="hidden"][data-field="selected_employers_data"]');
                if (employerHiddenInput) {
                    try {
                        taskData.selected_employers = JSON.parse(employerHiddenInput.value || '[]');

                        if (siteValue === 'Funcao' && taskData.selected_employers.length === 0) {
                             addLog(`Nenhum Empregador selecionado para '${siteName}' (obrigatório).`, 'SISTEMA', 'error');
                             formErrors = true;
                        }
                    } catch (e) {
                        addLog(`Erro ao processar empregadores selecionados para '${siteName}'.`, 'SISTEMA', 'error');
                        formErrors = true;
                        taskData.selected_employers = [];
                    }
                }



                if (allLoginsFound && !formErrors) {
                    tasksToRun.push(taskData);
                }


                if(formErrors){
                    console.warn(`Erros encontrados no card ${siteName}, pulando task.`);
                    formErrors = false;
                }

            });

            if (!allLoginsFound) {
                showDialog('error', 'Login Faltando', 'Um ou mais logins não foram encontrados. Verifique o Gerenciador de Logins.');
                return;
            }
            if (tasksToRun.length !== cards.length && tasksToRun.length === 0) {
                 showDialog('error', 'Configuração Incompleta', 'Verifique os campos obrigatórios não preenchidos em todas as automações (veja o console) e tente novamente.');
                 return;
            } else if (tasksToRun.length !== cards.length && tasksToRun.length > 0) {
                 showDialog('warning', 'Execução Parcial', `Algumas automações têm erros de configuração (veja o console) e serão puladas. Iniciando ${tasksToRun.length} automação(ões) válida(s)...`);
            }

            tasksRunning = tasksToRun.length;
            if (tasksRunning === 0) {

                 return;
            }

            addLog(`Iniciando ${tasksRunning} automações...`, 'SISTEMA', 'system');

            executeAllBtn.disabled = true;
            if (addAutomationBtn) addAutomationBtn.disabled = true;

            const consoleTitle = document.querySelector('.log-console-section h3');
            if (consoleTitle) {
                consoleTitle.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Console de Logs (Em execução...)';
            }

            const logConsoleSection = document.getElementById('logConsoleSection');
            if (logConsoleSection) {
                logConsoleSection.classList.remove('hidden');
                logConsoleSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }

            if (typeof gsap !== 'undefined') {
                gsap.fromTo(executeAllBtn,
                    { scale: 1 },
                    { scale: 1.05, duration: 0.1, yoyo: true, repeat: 1, ease: 'power2.inOut' }
                );
            }

            tasksToRun.forEach((taskData, index) => {
                addLog(`Enviando Tarefa #${index + 1} (${taskData.site}) para o servidor...`, 'SISTEMA');
                socket.emit('execute_task', taskData);
            });
        });
    }



    function initializeCustomSingleSelect(selectElement) {
        const trigger = selectElement.querySelector('.multiselect-trigger');
        const panel = selectElement.querySelector('.multiselect-panel');
        const searchInput = selectElement.querySelector('.multiselect-search');
        const listItems = selectElement.querySelectorAll('.multiselect-list li');
        const triggerSpan = trigger.querySelector('span');

        const isInModal = selectElement.closest('.modal-content');
        const parentContainer = !isInModal ? selectElement.closest('.add-automation-section, .automation-card') : null;

        function closeSelect() {
            selectElement.classList.remove('open');
            if (parentContainer) parentContainer.classList.remove('z-index-high');
            document.removeEventListener('click', closeOnClickOutside);
        }

        function closeOnClickOutside(event) {
            if (!selectElement.contains(event.target)) {
                closeSelect();
            }
        }

        if (!trigger) {

            return;
        }

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();

            const isOpen = selectElement.classList.toggle('open');

            if (parentContainer) parentContainer.classList.toggle('z-index-high', isOpen);

            if (isOpen) {
                if (searchInput) searchInput.value = '';
                if (listItems) listItems.forEach(item => item.style.display = '');
                if (searchInput) searchInput.focus();
                document.addEventListener('click', closeOnClickOutside);
            } else {
                 document.removeEventListener('click', closeOnClickOutside);
                 if (parentContainer) parentContainer.classList.remove('z-index-high');
            }
        });

        if (searchInput && listItems) {
            searchInput.addEventListener('input', () => {
                const searchTerm = searchInput.value.toLowerCase();
                listItems.forEach(item => {
                    const itemText = item.getAttribute('data-text') || item.textContent.toLowerCase();
                    item.style.display = itemText.includes(searchTerm) ? '' : 'none';
                });
            });
        }

        if (listItems && triggerSpan) {
            listItems.forEach(item => {
                item.addEventListener('click', (e) => {
                     e.stopPropagation();

                    const selectedValue = item.getAttribute('data-value');
                    const selectedText = item.textContent;

                    triggerSpan.textContent = selectedText;
                    triggerSpan.classList.add('has-selection');
                    selectElement.setAttribute('data-value', selectedValue);

                    if(selectElement.id === 'loginSiteSelectCustom') {
                        const hiddenInput = document.getElementById('loginSiteSelect');
                        if (hiddenInput) hiddenInput.value = selectedValue;
                        updateModalFields();
                    }


                    if (selectElement.id === 'employerTagFilterSelect') {
                        filterEmployerTags();
                    }
                    
                    if (selectElement.getAttribute('data-field') === 'tipo_tarefa') {
                        const card = selectElement.closest('.automation-card');
                        if (card && card.getAttribute('data-site') === 'Função') {
                            toggleFuncaoDateFields(card, selectedValue);
                        }
                    }


                    listItems.forEach(li => li.classList.remove('selected'));
                    item.classList.add('selected');

                    closeSelect();
                });
            });
        }
    }

    function initializeCustomMultiselect(multiselectElement) {

        const trigger = multiselectElement.querySelector('.multiselect-trigger');
        const panel = multiselectElement.querySelector('.multiselect-panel');
        const searchInput = multiselectElement.querySelector('.multiselect-search');
        const listItems = multiselectElement.querySelectorAll('.multiselect-list li');
        const triggerSpan = trigger.querySelector('span');
        const placeholderText = triggerSpan.textContent;

        const card = multiselectElement.closest('.automation-card');

        function closeMultiselectOnClickOutside(event) {
            if (!multiselectElement.contains(event.target)) {
                multiselectElement.classList.remove('open');
                if (card) card.classList.remove('z-index-high');
                document.removeEventListener('click', closeMultiselectOnClickOutside);
            }
        }

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.custom-singleselect.open, .custom-multiselect.open').forEach(openSelect => {
                if (openSelect !== multiselectElement) {
                    openSelect.classList.remove('open');
                    const otherParent = openSelect.closest('.add-automation-section, .automation-card, .modal-content');
                    if (otherParent) otherParent.classList.remove('z-index-high');
                }
            });

            const isOpen = multiselectElement.classList.toggle('open');
            if (card) card.classList.toggle('z-index-high', isOpen);

            if (isOpen) {
                searchInput.value = '';
                listItems.forEach(item => item.style.display = '');
                searchInput.focus();
                document.addEventListener('click', closeMultiselectOnClickOutside);
            } else {
                document.removeEventListener('click', closeMultiselectOnClickOutside);
            }
        });

        searchInput.addEventListener('input', () => {
            const searchTerm = searchInput.value.toLowerCase();
            listItems.forEach(item => {
                const itemText = item.getAttribute('data-text');
                const itemCode = item.getAttribute('data-value');

                const isVisible = itemText.includes(searchTerm) || itemCode.includes(searchTerm);
                item.style.display = isVisible ? '' : 'none';
            });
        });


        multiselectElement.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', updateTriggerText);
        });



        function updateTriggerText() {
            const selectedChecks = multiselectElement.querySelectorAll('input[type="checkbox"]:checked');
            if (selectedChecks.length === 0) {
                triggerSpan.textContent = placeholderText;
                triggerSpan.classList.remove('has-selection');
            } else if (selectedChecks.length === 1) {

                triggerSpan.textContent = selectedChecks[0].getAttribute('data-desc');
                triggerSpan.classList.add('has-selection');
            } else {
                triggerSpan.textContent = `${selectedChecks.length} selecionados`;
                triggerSpan.classList.add('has-selection');
            }
        }

        updateTriggerText();
    }


    const employerTagModal = document.getElementById('employerTagModal');
    const employerTagContainer = document.getElementById('employerTagContainer');
    const employerTagSearchInput = document.getElementById('employerTagSearchInput');
    const employerTagConfirmBtn = document.getElementById('employerTagModalConfirmBtn');
    const employerTagCancelBtn = document.getElementById('employerTagModalCancelBtn');
    const employerTagCloseBtn = document.getElementById('employerTagModalCloseBtn');
    const employerTagSelectionCount = document.getElementById('employerTagSelectionCount');
    const employerTagFilterSelectCustom = document.getElementById('employerTagFilterSelect');


    let currentEmployerTriggerBtn = null;
    let currentSelectedEmployers = [];


    function openEmployerTagModal(triggerBtn) {
        currentEmployerTriggerBtn = triggerBtn;
        employerTagContainer.innerHTML = '';
        currentSelectedEmployers = [];


        const hiddenInput = triggerBtn.closest('.form-group').querySelector('input[type="hidden"][data-field="selected_employers_data"]');
        let previouslySelectedCodes = [];
        try {
            const data = JSON.parse(hiddenInput.value || '[]');
            previouslySelectedCodes = data.map(item => item.codigo);
            currentSelectedEmployers = data;
        } catch (e) { console.error("Erro ao ler empregadores selecionados:", e); }



        LIST_FUNCAO_EMPREGADORES.forEach(emp => {
            const tagLabel = document.createElement('label');
            tagLabel.className = 'tag-item';
            tagLabel.setAttribute('data-text', emp.desc.toLowerCase());
            tagLabel.setAttribute('data-code', emp.codigo);

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.value = emp.codigo;
            checkbox.checked = previouslySelectedCodes.includes(emp.codigo);

            const customCheckbox = document.createElement('span');
            customCheckbox.className = 'checkbox-custom';
            customCheckbox.innerHTML = '<i class="fa-solid fa-check"></i>';

            const nameSpan = document.createElement('span');
            nameSpan.textContent = emp.desc;

            tagLabel.appendChild(checkbox);
            tagLabel.appendChild(customCheckbox);
            tagLabel.appendChild(nameSpan);


            checkbox.addEventListener('change', (e) => {
                const code = e.target.value;
                const desc = emp.desc;
                if (e.target.checked) {
                    tagLabel.classList.add('selected');
                    currentSelectedEmployers.push({ codigo: code, desc: desc });
                } else {
                    tagLabel.classList.remove('selected');
                    currentSelectedEmployers = currentSelectedEmployers.filter(item => item.codigo !== code);
                }
                updateEmployerTagSelectionCount();
            });


            if (checkbox.checked) {
                tagLabel.classList.add('selected');
            }

            employerTagContainer.appendChild(tagLabel);
        });


        employerTagFilterSelectCustom.setAttribute('data-value', 'todos');
        const filterTriggerSpan = employerTagFilterSelectCustom.querySelector('.multiselect-trigger span');
        if(filterTriggerSpan) filterTriggerSpan.textContent = 'Todos';
        employerTagFilterSelectCustom.querySelectorAll('.multiselect-list li').forEach(li => {
            li.classList.toggle('selected', li.getAttribute('data-value') === 'todos');
        });


        updateEmployerTagSelectionCount();
        employerTagSearchInput.value = '';
        filterEmployerTags();
        openModal(employerTagModal);
    }


    function updateEmployerTagSelectionCount() {
        employerTagSelectionCount.textContent = `${currentSelectedEmployers.length} selecionado(s)`;
    }


    function filterEmployerTags() {
        const searchTerm = employerTagSearchInput.value.toLowerCase();
        const filterStatus = employerTagFilterSelectCustom.getAttribute('data-value');
        const tags = employerTagContainer.querySelectorAll('.tag-item');

        tags.forEach(tag => {
            const text = tag.getAttribute('data-text');
            const code = tag.getAttribute('data-code');
            const checkbox = tag.querySelector('input[type="checkbox"]');
            const isChecked = checkbox.checked;


            let statusMatch = false;
            if (filterStatus === 'todos') {
                statusMatch = true;
            } else if (filterStatus === 'marcados' && isChecked) {
                statusMatch = true;
            } else if (filterStatus === 'desmarcados' && !isChecked) {
                statusMatch = true;
            }


            const searchMatch = text.includes(searchTerm) || code.includes(searchTerm);


            tag.style.display = (statusMatch && searchMatch) ? 'flex' : 'none';
        });
    }


    if (employerTagSearchInput) {
        employerTagSearchInput.addEventListener('input', filterEmployerTags);
    }



    if (employerTagConfirmBtn) {
        employerTagConfirmBtn.addEventListener('click', () => {
            if (currentEmployerTriggerBtn) {

                const hiddenInput = currentEmployerTriggerBtn.closest('.form-group').querySelector('input[type="hidden"][data-field="selected_employers_data"]');
                hiddenInput.value = JSON.stringify(currentSelectedEmployers);


                const triggerSpan = currentEmployerTriggerBtn.querySelector('span');
                if (currentSelectedEmployers.length === 0) {
                    triggerSpan.textContent = 'Nenhum empregador selecionado';
                    currentEmployerTriggerBtn.classList.remove('has-selection');
                } else if (currentSelectedEmployers.length === 1) {
                    triggerSpan.textContent = currentSelectedEmployers[0].desc;
                    currentEmployerTriggerBtn.classList.add('has-selection');
                } else {
                    triggerSpan.textContent = `${currentSelectedEmployers.length} selecionados`;
                    currentEmployerTriggerBtn.classList.add('has-selection');
                }
            }
            closeModal(employerTagModal);
        });
    }

    if (employerTagCancelBtn) {
        employerTagCancelBtn.addEventListener('click', () => closeModal(employerTagModal));
    }
    if (employerTagCloseBtn) {
        employerTagCloseBtn.addEventListener('click', () => closeModal(employerTagModal));
    }



    document.querySelectorAll('.custom-multiselect').forEach(initializeCustomMultiselect);
    document.querySelectorAll('.custom-singleselect').forEach(initializeCustomSingleSelect);



    loadUserLogins();
}