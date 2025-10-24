# automation_backend/credbase.py
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager

class CredbaseWorker:
    """
    Worker para o Credbase, adaptado para callbacks.
    """
    def __init__(
        self, 
        usuario, 
        senha, 
        convenio, 
        on_progress=print, 
        on_finish=lambda: None, 
        on_error=print, 
        on_2fa_required=lambda: None
    ):
        self.usuario = usuario
        self.senha = senha
        self.convenio = convenio
        self.driver = None
        self.wait = None
        
        # Callbacks
        self.on_progress = on_progress
        self.on_finish = on_finish
        self.on_error = on_error
        self.on_2fa_required = on_2fa_required

    def run(self):
        """Etapa 1: Login e solicitação de 2FA."""
        try:
            self.on_progress(">>> [Credbase] Iniciando automação...")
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

            login_url = "https://akrk.blueservice.app/"
            self.on_progress(f">>> Acessando: {login_url}")
            self.driver.get(login_url)

            self.on_progress(">>> Preenchendo credenciais...")
            self.wait.until(
                EC.visibility_of_element_located((By.ID, "username"))
            ).send_keys(self.usuario)
            self.driver.find_element(By.ID, "passwd").send_keys(self.senha)

            self.on_progress(">>> Clicando em 'Autenticar'...")
            autenticar_button = self.wait.until(
                EC.element_to_be_clickable((By.XPATH, "//a[contains(., 'Autenticar')]"))
            )
            autenticar_button.click()

            self.on_progress(">>> Login inicial enviado. Aguardando página 2FA...")
            self.wait.until(EC.visibility_of_element_located((By.ID, "token")))

            self.on_progress(">>> A automação está pausada aguardando o código 2FA.")
            self.on_2fa_required() # Emite o sinal para o server.py

        except Exception as e:
            error_msg = f"Falha na etapa de login inicial: {str(e)}"
            self.on_progress(f">>> ERRO [Credbase]: {error_msg}")
            self.cleanup(error_msg)

    def submit_two_factor_code(self, code):
        """Etapa 2: Recebe o código 2FA e continua a automação."""
        try:
            if not self.driver:
                error_msg = "O navegador não está mais ativo. A automação foi interrompida."
                self.on_progress(f">>> ERRO: {error_msg}")
                self.on_error(error_msg)
                return

            self.on_progress(f">>> Enviando código 2FA...")

            campo_2fa = self.wait.until(
                EC.visibility_of_element_located((By.ID, "token"))
            )
            campo_2fa.send_keys(code)

            self.on_progress(">>> Clicando em 'Validar'...")
            validar_button = self.wait.until(
                EC.element_to_be_clickable((By.XPATH, "//a[contains(., 'Validar')]"))
            )
            validar_button.click()

            try:
                self.on_progress(">>> Verificando se é necessário sobrescrever a sessão...")
                short_wait = WebDriverWait(self.driver, 3)
                sim_button = short_wait.until(
                    EC.element_to_be_clickable(
                        (
                            By.XPATH,
                            "//a[contains(@onclick, 'duploFatorSobreescrever(true)')]",
                        )
                    )
                )
                self.on_progress(">>> Sessão anterior encontrada. Clicando em 'Sim' para continuar...")
                sim_button.click()
            except:
                self.on_progress(">>> Nenhuma sessão para sobrescrever. Continuando...")
                pass

            self.on_progress(">>> Clicando no ícone do menu...")
            menu_icon = self.wait.until(
                EC.element_to_be_clickable((By.CLASS_NAME, "div_menu_esq_icons_015"))
            )
            menu_icon.click()

            self.on_progress(">>> Clicando em 'Contratos'...")
            contratos_link = self.wait.until(
                EC.element_to_be_clickable(
                    (By.XPATH, "//span[contains(., 'Contratos')]")
                )
            )
            contratos_link.click()

            self.on_progress(">>> Abrindo o painel de filtros...")
            filtro_icon = self.wait.until(
                EC.element_to_be_clickable(
                    (By.XPATH, "//img[@src='_elementos/icon_filtro_btn.png']")
                )
            )
            filtro_icon.click()

            self.on_progress(">>> Marcando as situações do contrato...")
            self.wait.until(
                EC.element_to_be_clickable((By.NAME, "filtro_situacao_1"))
            ).click()
            self.wait.until(
                EC.element_to_be_clickable((By.NAME, "filtro_situacao_2"))
            ).click()
            self.wait.until(
                EC.element_to_be_clickable((By.NAME, "filtro_situacao_3"))
            ).click()
            self.wait.until(
                EC.element_to_be_clickable((By.NAME, "filtro_situacao_4"))
            ).click()

            self.on_progress(">>> Clicando no seletor de convênio...")
            convenio_dropdown = self.wait.until(
                EC.element_to_be_clickable(
                    (By.CSS_SELECTOR, "#id_convenio a.smart-select-single")
                )
            )
            convenio_dropdown.click()

            self.on_progress(f">>> Selecionando o convênio: '{self.convenio}'...")
            convenio_option = self.wait.until(
                EC.element_to_be_clickable(
                    (
                        By.XPATH,
                        f"//div[@id='id_convenio']//li[normalize-space()='{self.convenio}']",
                    )
                )
            )
            convenio_option.click()

            self.on_progress(">>> Clicando em 'Download Excel com Dados do Cliente'...")
            download_button = self.wait.until(
                EC.element_to_be_clickable(
                    (
                        By.XPATH,
                        "//a[normalize-space()='Download Excel com Dados do Cliente']",
                    )
                )
            )
            download_button.click()

            self.on_progress(">>> Relatório solicitado. Aguardando modal de acompanhamento...")

            acompanhar_link = self.wait.until(
                EC.element_to_be_clickable((By.LINK_TEXT, "Acompanhar andamento."))
            )
            acompanhar_link.click()

            self.on_progress(">>> Clicou em 'Acompanhar andamento.'.")
            self.on_progress(">>> Localizando o novo relatório (ícone de relógio)...")

            waiting_icon_xpath = "//img[contains(@src, 'but_waiting.png')]"
            waiting_icon = self.wait.until(
                EC.visibility_of_element_located((By.XPATH, waiting_icon_xpath))
            )

            target_cell = waiting_icon.find_element(By.XPATH, "./parent::td")
            target_cell_id = target_cell.get_attribute("id")

            self.on_progress(f">>> Relatório encontrado (ID da Célula: {target_cell_id}).")
            self.on_progress(">>> Monitorando... O robô aguardará e atualizará a página a cada 15s (máx 60 min).")

            timeout_seconds = 3600 # 60 minutos
            start_time = time.time()
            download_link_found = False
            download_link_xpath = f"//td[@id='{target_cell_id}']//a"

            while (time.time() - start_time) < timeout_seconds:
                try:
                    short_wait = WebDriverWait(self.driver, 5)
                    download_link = short_wait.until(
                        EC.element_to_be_clickable((By.XPATH, download_link_xpath))
                    )
                    self.on_progress(">>> Relatório pronto! Clicando no link para baixar...")
                    download_link.click()
                    download_link_found = True
                    break
                except Exception:
                    self.on_progress(f">>> [Refresh] Ainda processando... Atualizando em 15 segundos.")
                    time.sleep(15)
                    try:
                        self.driver.refresh()
                    except Exception as refresh_error:
                        self.on_progress(f">>> AVISO: Falha menor ao atualizar página: {refresh_error}")
                        time.sleep(5)

            if not download_link_found:
                raise Exception("O relatório demorou mais de 60 minutos para processar.")

            self.on_progress("\n>>> SUCESSO! [Credbase] Download do relatório final iniciado.")
            self.on_progress(">>> O navegador permanecerá aberto para sua interação.")
            self.on_finish()

        except Exception as e:
            error_msg = f"Código 2FA inválido ou falha posterior: {str(e)}"
            self.on_progress(f">>> ERRO [Credbase]: {error_msg}")
            self.cleanup(error_msg)

    def cleanup(self, error_message):
        """Encerra a automação e reporta um erro."""
        self.on_progress(f">>> Encerrando automação devido a uma falha: {error_message}")
        if self.driver:
            self.driver.quit()
        self.on_error(error_message)