document.addEventListener('DOMContentLoaded', () => {

    const themeToggleBtns = document.querySelectorAll('#themeToggleBtn');
    const currentTheme = localStorage.getItem('theme');
    if (currentTheme === 'dark') {
        document.body.classList.add('dark-mode');
    }
    const toggleTheme = () => {
        const isDark = document.body.classList.toggle('dark-mode');
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        if (typeof gsap !== 'undefined') {
            gsap.to('body', {
                backgroundColor: isDark ? '#101216' : '#F4F7FA',
                color: isDark ? '#FFFFFF' : '#12151A',
                duration: 0.3
            });
        } else {
             document.body.style.backgroundColor = isDark ? '#101216' : '#F4F7FA';
             document.body.style.color = isDark ? '#FFFFFF' : '#12151A';
        }
    };
    themeToggleBtns.forEach(btn => btn.addEventListener('click', toggleTheme));

    document.querySelectorAll('input[type="text"], input[type="email"], input[type="password"], input[type="date"], select').forEach(el => {
        const formGroup = el.closest('.form-group');
        if (formGroup && formGroup.querySelector('label')) {
            el.addEventListener('focus', () => formGroup.classList.add('is-focused'));
            el.addEventListener('blur', () => formGroup.classList.remove('is-focused'));
        }
    });

    window.openModal = (modal) => {
        if (!modal || !gsap) {
             if(modal) modal.classList.add('is-visible');
             return;
        }

        modal.classList.add('is-visible');
        const modalContent = modal.querySelector('.modal-content');

        gsap.to(modal, {
            opacity: 1,
            duration: 0.3,
            ease: 'power2.out'
        });
        gsap.fromTo(modalContent,
            { opacity: 0, scale: 0.95, y: -20 },
            { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'power2.out' }
        );
    };

    window.closeModal = (modal) => {
        if (!modal || !gsap) {
            if(modal) modal.classList.remove('is-visible');
            return;
        }

        const modalContent = modal.querySelector('.modal-content');

        gsap.to(modalContent, {
            opacity: 0,
            scale: 0.95,
            y: -20,
            duration: 0.2,
            ease: 'power2.in'
        });
        gsap.to(modal, {
            opacity: 0,
            duration: 0.2,
            delay: 0.1,
            ease: 'power2.in',
            onComplete: () => {
                modal.classList.remove('is-visible');
            }
        });
    };

    const notificationDialog = document.getElementById('notificationDialog');
    const dialogCloseBtn = document.getElementById('dialogCloseBtn');

    const dialogIcons = {
        success: 'fa-solid fa-check-circle',
        error: 'fa-solid fa-times-circle',
        loading: 'fa-solid fa-spinner'
    };

    window.showDialog = (type, title, message, logMsg = "") => {
        if (!notificationDialog) return;

        const dialogTitle = notificationDialog.querySelector('#dialogTitle');
        const dialogMessage = notificationDialog.querySelector('#dialogMessage');
        const dialogLogMessage = notificationDialog.querySelector('#dialogLogMessage');
        const dialogIcon = notificationDialog.querySelector('.dialog-icon i');

        if (dialogTitle) dialogTitle.textContent = title;
        if (dialogMessage) dialogMessage.textContent = message;

        if (dialogLogMessage) {
            dialogLogMessage.textContent = logMsg;
            dialogLogMessage.style.display = logMsg ? 'block' : 'none';
        }

        notificationDialog.className = 'dialog-overlay';
        notificationDialog.classList.add(`dialog-${type}`);

        if (dialogIcon) {
            dialogIcon.className = '';
            dialogIcons[type].split(' ').forEach(cls => dialogIcon.classList.add(cls));
            dialogIcon.classList.toggle('fa-spin', type === 'loading');
        }

        notificationDialog.classList.add('is-visible');

        if (gsap) {
             const dialogContent = notificationDialog.querySelector('.dialog-content');
             gsap.to(notificationDialog, {
                opacity: 1,
                duration: 0.3,
                ease: 'power2.out'
             });
             gsap.fromTo(dialogContent,
                { opacity: 0, scale: 0.95 },
                { opacity: 1, scale: 1, duration: 0.3, ease: 'power2.out' }
             );
        }
    };

    window.closeDialog = () => {
        if (!notificationDialog) return;

        if (gsap) {
             const dialogContent = notificationDialog.querySelector('.dialog-content');
             gsap.to(dialogContent, {
                opacity: 0,
                scale: 0.95,
                duration: 0.2,
                ease: 'power2.in'
             });
             gsap.to(notificationDialog, {
                opacity: 0,
                duration: 0.2,
                delay: 0.1,
                ease: 'power2.in',
                onComplete: () => {
                    notificationDialog.classList.remove('is-visible');
                }
             });
        } else {
            notificationDialog.classList.remove('is-visible');
        }
    };

    if (dialogCloseBtn) {
        dialogCloseBtn.addEventListener('click', closeDialog);
    }

    const loginForm = document.getElementById('loginForm');
    const mainContainer = document.querySelector('.main-container');
    const homeLink = document.getElementById('homeLink');

    if (loginForm || homeLink) {
        initializeAuthPage();
    }
    else if (mainContainer) {
        initializeDashboardPage();
    }

});