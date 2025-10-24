# automation_backend/front.py
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager
from selenium.common.exceptions import TimeoutException, NoSuchElementException

class FrontWorker:
    """
    Worker para o Front, adaptado para callbacks.
    """
    def __init__(
        self, 
        usuario, 
        senha, 
        convenio, 
        consignataria, 
        fundo, 
        on_progress=print, 
        on_finish=lambda: None, 
        on_error=print
    ):
        self.usuario = usuario
        self.senha = senha
        # Campos de filtro
        self.convenio = convenio          # Obrigatório
        self.consignataria = consignataria  # Opcional
        self.fundo = fundo                # Opcional

        self.driver = None
        self.wait = None
        
        # Callbacks
        self.on_progress = on_progress
        self.on_finish = on_finish
        self.on_error = on_error

    def run(self):
        try:
            self.on_progress(">>> [Front] Iniciando automação do navegador...")
            servico = ChromeService(ChromeDriverManager().install())
            options = webdriver.ChromeOptions()
            options.add_experimental_option("detach", True) # Mantém o navegador aberto
            self.driver = webdriver.Chrome(service=servico, options=options)
            self.wait = WebDriverWait(self.driver, 20)

            try:
                self.on_progress(">>> Maximizando a janela do navegador...")
                self.driver.maximize_window()
            except Exception as e:
                self.on_progress(f">>> AVISO: Não foi possível maximizar a janela. {e}")

            login_url = "https://crm.consigfront.com.br/crm/?pg=home"
            self.on_progress(f">>> Acessando: {login_url}")
            self.driver.get(login_url)

            self.on_progress(">>> Preenchendo credenciais...")
            self.wait.until(
                EC.visibility_of_element_located((By.ID, "login"))
            ).send_keys(self.usuario)
            self.driver.find_element(By.ID, "password").send_keys(self.senha)

            self.on_progress(">>> Clicando em 'ENTRAR'...")
            self.wait.until(
                EC.element_to_be_clickable((By.ID, "btn-login"))
            ).click()

            # --- Verificação Pós-Login ---
            self.on_progress(">>> Verificando sucesso do login (aguardando elemento pós-login)...")
            try:
                # Espera pelo link 'Carteira'
                carteira_link_xpath = "//a[contains(@href, 'pg=conciliacoes') and .//span[normalize-space()='Carteira']]"
                WebDriverWait(self.driver, 10).until(
                    EC.element_to_be_clickable((By.XPATH, carteira_link_xpath))
                )
                self.on_progress(">>> Elemento pós-login encontrado.")
            except TimeoutException:
                # Se falhar em 10s, o login é considerado falho
                raise Exception(
                    "Login falhou ou dashboard não carregou em 10s. Verifique usuário/senha ou a estabilidade do site."
                )
            # --- Fim da Verificação ---

            self.on_progress(">>> Login realizado com sucesso.")
            self.on_progress(">>> Navegando para 'Carteira'...")
            
            carteira_link_xpath = "//a[contains(@href, 'pg=conciliacoes') and .//span[normalize-space()='Carteira']]"
            carteira_link = self.wait.until(
                EC.element_to_be_clickable((By.XPATH, carteira_link_xpath))
            )
            carteira_link.click()

            self.on_progress(">>> Aguardando página da carteira carregar...")
            # Espera a URL mudar E o botão de download do modal aparecer
            self.wait.until(EC.url_contains("pg=conciliacoes"))
            download_button_modal_xpath = "//a[contains(@onclick, \"$('#downloadModal').modal('show')\")]"
            self.wait.until(
                EC.element_to_be_clickable((By.XPATH, download_button_modal_xpath))
            ).click()

            self.on_progress(">>> Abrindo modal de filtros de download...")
            # Espera o modal ficar visível
            self.wait.until(
                EC.visibility_of_element_located((By.ID, "downloadModal"))
            )

            # --- Seleção dos Filtros no Modal ---

            # 1. Convênio (Obrigatório)
            if not self.convenio:
                 raise ValueError("Convênio não foi fornecido para o FrontWorker.")

            self.on_progress(f">>> Selecionando Convênio: '{self.convenio}'...")
            select_convenio_el = self.wait.until(
                EC.presence_of_element_located((By.ID, "codConvenioFiltro"))
            )
            select_convenio = Select(select_convenio_el)
            try:
                select_convenio.select_by_visible_text(self.convenio)
            except NoSuchElementException:
                raise Exception(f"Convênio '{self.convenio}' não encontrado na lista.")

            # 2. Consignatária (Opcional)
            if self.consignataria:
                self.on_progress(f">>> Selecionando Consignatária: '{self.consignataria}'...")
                select_consignataria_el = self.wait.until(
                    EC.presence_of_element_located((By.ID, "consignataria"))
                )
                select_consignataria = Select(select_consignataria_el)
                try:
                    select_consignataria.select_by_visible_text(self.consignataria)
                except NoSuchElementException:
                    self.on_progress(f">>> AVISO [Front]: Consignatária '{self.consignataria}' não encontrada na lista. Continuando sem ela...")
            else:
                self.on_progress(">>> Consignatária não informada. Pulando...")

            # 3. Fundo (Opcional)
            if self.fundo:
                self.on_progress(f">>> Selecionando Fundo: '{self.fundo}'...")
                select_fundo_el = self.wait.until(
                    EC.presence_of_element_located((By.ID, "fundo"))
                )
                select_fundo = Select(select_fundo_el)
                try:
                    select_fundo.select_by_visible_text(self.fundo)
                except NoSuchElementException:
                     self.on_progress(f">>> AVISO [Front]: Fundo '{self.fundo}' não encontrado na lista. Continuando sem ele...")
            else:
                self.on_progress(">>> Fundo não informado. Pulando...")

            time.sleep(1) # Respiro

            self.on_progress(">>> Clicando em 'Download' no modal...")
            final_download_button_xpath = "//div[@id='downloadModal']//button[contains(@onclick, 'downloadComFiltro()')]"
            final_download_button = self.wait.until(
                EC.element_to_be_clickable((By.XPATH, final_download_button_xpath))
            )
            # Usando clique JS para mais estabilidade
            self.driver.execute_script("arguments[0].click();", final_download_button)

            self.on_progress("\n>>> SUCESSO! [Front] Download do relatório solicitado.")
            self.on_progress(">>> O navegador permanecerá aberto para sua interação.")
            self.on_finish()

        except Exception as e:
            error_msg = f"Falha inesperada na automação: {str(e)}"
            self.on_progress(f">>> ERRO [Front]: {error_msg}")
            self.cleanup(error_msg)

    def cleanup(self, error_message):
        """Encerra a automação e reporta um erro."""
        self.on_progress(f">>> Encerrando automação do Front devido a uma falha: {error_message}")
        if self.driver:
            try:
                self.driver.quit()
            except Exception as e:
                self.on_progress(f">>> AVISO: Erro ao tentar fechar o navegador: {e}")
        self.on_error(error_message)