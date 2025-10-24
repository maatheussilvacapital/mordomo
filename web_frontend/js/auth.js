function initializeAuthPage() {
    
    const loginForm = document.getElementById('loginForm');
    const homeLink = document.getElementById('homeLink');

    if (homeLink) {
        if (typeof gsap !== 'undefined') {
             gsap.from('.login-form', { opacity: 0, y: 50, duration: 0.5, delay: 0.2 });
        }
        homeLink.addEventListener('click', async (e) => {
            e.preventDefault();
            
            const icon = homeLink.querySelector('i');
            if (icon) {
                icon.className = 'fa-solid fa-spinner fa-spin';
            }

            try {
                const { data: { session } } = await _supabase.auth.getSession();
                if (session) {
                    window.location.href = 'index.html';
                } else {
                    window.location.href = 'login.html';
                }
            } catch (error) {
                console.error('Erro ao verificar sessão:', error);
                window.location.href = 'login.html'; 
            }
        });
    }

    if (loginForm) {
         if (typeof gsap !== 'undefined') {
            gsap.from('.login-form', { opacity: 0, y: 50, duration: 0.5, delay: 0.2 });
         }
        
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            
            showDialog('loading', 'Autenticando...', 'Aguarde, conectando ao servidor...');

            try {
                const { data, error } = await _supabase.auth.signInWithPassword({
                    email: email,
                    password: password,
                });

                if (error) {
                    throw error;
                }

                showDialog('success', 'Login Efetuado!', 'Você será redirecionado para o dashboard...');
                
                if (typeof gsap !== 'undefined') {
                    gsap.delayedCall(1.5, () => {
                        window.location.href = 'index.html';
                    });
                } else {
                    setTimeout(() => { window.location.href = 'index.html'; }, 1500);
                }


            } catch (error) {
                console.error('Erro no login:', error.message);
                showDialog('error', 'Falha no Login', 'Verifique seu e-mail ou senha e tente novamente.');
            }
        });
    }
}