import time
from datetime import datetime
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager
from selenium.common.exceptions import StaleElementReferenceException, TimeoutException, NoSuchElementException

def _normalize_string(text: str) -> str:
    if not isinstance(text, str):
        return ""
    return " ".join(text.split()).upper()

def format_date_to_ddmmyyyy(date_str_yyyy_mm_dd: str) -> str:
    try:
        date_obj = datetime.strptime(date_str_yyyy_mm_dd, '%Y-%m-%d')
        return date_obj.strftime('%d/%m/%Y')
    except (ValueError, TypeError):
        print(f"AVISO: Não foi possível converter a data '{date_str_yyyy_mm_dd}'. Usando o valor original.")
        return date_str_yyyy_mm_dd


class BaseFuncaoWorker:
    def __init__(
        self,
        usuario,
        senha,
        data_inicial,
        data_final,
        on_progress=print,
        on_finish=lambda: None,
        on_error=print
    ):
        self.usuario = usuario
        self.senha = senha
        self.data_inicial = data_inicial
        self.data_final = data_final
        self.driver = None
        self.wait = None
        self.fi_session_id = None

        self.on_progress = on_progress
        self.on_finish = on_finish
        self.on_error = on_error

    def login_and_get_session(self):
        try:
            self.on_progress(">>> Iniciando automação do navegador...")
            servico = ChromeService(ChromeDriverManager().install())
            options = webdriver.ChromeOptions()
            options.add_experimental_option("detach", True)
            self.driver = webdriver.Chrome(service=servico, options=options)
            self.wait = WebDriverWait(self.driver, 20)

            try:
                self.on_progress(">>> Maximizando a janela do navegador...")
                self.driver.maximize_window()
            except Exception as e:
                self.on_progress(f">>> AVISO: Não foi possível maximizar a janela. {e}")

            self.on_progress(">>> Acessando o site e fazendo login...")
            login_url = "https://cc.netcapital.com.br/WebFIMenuMVC/Login/AC.UI.LOGIN.aspx"
            self.driver.get(login_url)
            self.wait.until(EC.visibility_of_element_located((By.ID, "EUsuario_CAMPO"))).send_keys(self.usuario)
            self.driver.find_element(By.ID, "ESenha_CAMPO").send_keys(self.senha)
            self.wait.until(EC.element_to_be_clickable((By.ID, "lnkEntrar"))).click()

            self.on_progress(">>> Login realizado. Navegando para S.I.C...")
            acessorios_xpath = "//div[@class='divTit' and contains(normalize-space(), 'ACESSÓRIOS')]"
            self.wait.until(EC.element_to_be_clickable((By.XPATH, acessorios_xpath))).click()

            time.sleep(1)

            self.wait.until(EC.element_to_be_clickable((By.LINK_TEXT, "S.I.C"))).click()

            time.sleep(1)

            self.on_progress(">>> Capturando chave de sessão (FISession)...")
            self.wait.until(EC.url_contains("FISession"))
            url_atual = self.driver.current_url
            self.fi_session_id = url_atual.split("FISession=")[1].split("&")[0]
            return True
        except Exception as e:
            self.on_progress(f">>> ERRO na etapa de login/navegação: {str(e)}")
            return False

    def run(self):
        raise NotImplementedError("Este método deve ser implementado pela subclasse.")

    def cleanup(self, error_message):
        self.on_progress(f">>> Encerrando automação devido a uma falha: {error_message}")
        if self.driver:
            self.driver.quit()
        self.on_error(error_message)


class FuncaoRelatorioPrincipalWorker(BaseFuncaoWorker):
    def __init__(
        self,
        usuario,
        senha,
        data_inicial,
        data_final,
        selected_employers,
        on_progress=print,
        on_finish=lambda: None,
        on_error=print
    ):
        super().__init__(
            usuario, senha, data_inicial, data_final, on_progress, on_finish, on_error
        )
        self.selected_employers_map = {_normalize_string(item['desc']): item for item in selected_employers}
        self.selected_employers_codes = {item['codigo'] for item in selected_employers if item['codigo']}
        self.empregadores_encontrados = set()

    def run(self):
        if not self.login_and_get_session():
            self.cleanup("Falha no Login ou captura de sessão.")
            return

        try:
            url_relatorio_principal = (
                f"https://cc.netcapital.com.br/WebSIC/MenuWeb/operacional/RequisicaoRelatorio/UI.QC.Rel.aspx"
                f"?codsist=1012&codkit=167&codinst=1&FISession={self.fi_session_id}"
            )
            self.driver.get(url_relatorio_principal)
            self.on_progress(">>> Acessando a página do Relatório Principal (167)...")
            self.on_progress(">>> Preenchendo formulário...")

            data_inicial_formatada = format_date_to_ddmmyyyy(self.data_inicial)
            data_final_formatada = format_date_to_ddmmyyyy(self.data_final)
            self.on_progress(f">>> Formatando datas para: {data_inicial_formatada} - {data_final_formatada}")


            self.wait.until(EC.visibility_of_element_located((By.ID, "ctl00_Cph_ucVar_ucVarU_dl_ctl09_uc_UCPERIODO_UCDTINI_E_Data_CAMPO"))).send_keys(data_inicial_formatada)
            self.wait.until(EC.visibility_of_element_located((By.ID, "ctl00_Cph_ucVar_ucVarU_dl_ctl09_uc_UCPERIODO_UCDTFIM_E_Data_CAMPO"))).send_keys(data_final_formatada)

            self.on_progress(">>> Selecionando 'EMPREGADOR' como tipo de quebra...")
            select_element = self.wait.until(EC.presence_of_element_located((By.XPATH, "//option[@value='TMCODORG4']/ancestor::select")))
            Select(select_element).select_by_value("TMCODORG4")

            time.sleep(1)

            self.wait.until(EC.element_to_be_clickable((By.ID, "ctl00_Cph_ucVar_ucVarU_dl_ctl09_uc_FIDLstBxTipoQuebra_btnMoverParaDestino"))).click()

            time.sleep(1)

            self.on_progress(">>> Selecionando formato de entrega para CSV...")
            Select(self.wait.until(EC.presence_of_element_located((By.ID, "ctl00_Cph_ucReq_ucEntr_RQFMTARQ_CAMPO")))).select_by_value("C")

            time.sleep(1)


            self.on_progress(">>> Abrindo Filtro Adicional (tentando por 5 min a cada 15s)...")
            filtro_button_id = "btnFiltro_txt"
            iframe_tag_name = "iframe"
            timeout_loop = 300
            intervalo_loop = 15
            start_time_loop = time.time()
            iframe_encontrado = False

            while (time.time() - start_time_loop) < timeout_loop:
                try:
                    filtro_button = self.wait.until(EC.element_to_be_clickable((By.ID, filtro_button_id)))
                    self.driver.execute_script("arguments[0].click();", filtro_button)
                    self.on_progress(">>> Botão de filtro clicado. Verificando o iframe...")

                    short_wait = WebDriverWait(self.driver, 2)
                    short_wait.until(EC.frame_to_be_available_and_switch_to_it((By.TAG_NAME, iframe_tag_name)))

                    self.on_progress(">>> Iframe encontrado! Continuando a tarefa...")
                    iframe_encontrado = True
                    break
                except TimeoutException:
                    self.on_progress(f">>> Iframe não apareceu. Aguardando {intervalo_loop}s para tentar novamente...")
                    try:
                        self.driver.switch_to.default_content()
                    except: pass
                    time.sleep(max(0, intervalo_loop - 2))
                except Exception as e:
                    self.on_progress(f">>> AVISO: Erro ao tentar clicar no filtro: {e}. Aguardando {intervalo_loop}s...")
                    try:
                        self.driver.switch_to.default_content()
                    except: pass
                    time.sleep(intervalo_loop)

            if not iframe_encontrado:
                raise Exception("ERRO: O iframe do Filtro Adicional não apareceu após 5 minutos.")


            self.on_progress(">>> Foco mudou para a janela de filtro (iframe).")
            self.on_progress(">>> Selecionando filtro por 'EMPREGADOR'...")
            self.wait.until(EC.element_to_be_clickable((By.XPATH, "//option[@value='TORG4']"))).click()

            ordem_dropdown_id = "ctl00_Cph_ucFp_tcFp_abaFpLst_ucFpLst_cboOrdem_CAMPO"
            self.on_progress(">>> Aguardando opções de ordenação carregarem...")
            self.wait.until(EC.presence_of_element_located((By.XPATH, f"//select[@id='{ordem_dropdown_id}']/option[@value='O4DESCR']")))

            self.on_progress(">>> Ordenando por 'Descrição'...")
            Select(self.driver.find_element(By.ID, ordem_dropdown_id)).select_by_value("O4DESCR")

            time.sleep(1)

            if not self.selected_employers_map:
                self.on_progress(">>> Nenhum empregador selecionado, clicando em 'Confirmar'.")
            else:
                self.on_progress(">>> Iniciando seleção de empregadores no filtro...")
                page_count = 1
                while True:
                    self.on_progress(f">>> Lendo página {page_count} do filtro...")
                    rows = self.wait.until(EC.presence_of_all_elements_located((By.XPATH, "//tr[@class='normal' or @class='alternate fundorowalternado']")))
                    try:
                        primeiro_item_da_pagina = rows[0]
                    except IndexError:
                        break

                    for row in rows:
                        try:
                            cols = row.find_elements(By.TAG_NAME, "td")
                            site_code = cols[0].get_attribute('textContent').strip()
                            site_desc_normalized = _normalize_string(cols[1].get_attribute('textContent'))

                            if (site_desc_normalized in self.selected_employers_map) or (site_code and site_code in self.selected_employers_codes):
                                checkbox = row.find_element(By.XPATH, ".//input[@type='checkbox']")
                                if not checkbox.is_selected():
                                    checkbox.click()
                                    original_desc = "N/A"
                                    if site_desc_normalized in self.selected_employers_map:
                                        original_desc = self.selected_employers_map[site_desc_normalized]['desc']

                                    self.on_progress(f">>> SELECIONADO: [{site_code}] {original_desc}")

                                self.empregadores_encontrados.add(site_desc_normalized)
                                if site_code: self.empregadores_encontrados.add(site_code)
                        except Exception:
                            continue


                    found_descs = {item for item in self.empregadores_encontrados if item in self.selected_employers_map}
                    for item in self.empregadores_encontrados:
                        if item in self.selected_employers_codes:
                            for desc, data in self.selected_employers_map.items():
                                if data['codigo'] == item: found_descs.add(desc)

                    if len(found_descs) == len(self.selected_employers_map):
                         self.on_progress(">>> Todos os empregadores foram selecionados.")
                         break

                    try:
                        next_page_link = self.driver.find_element(By.XPATH, "//td[@colspan='3']//table//span[not(ancestor::a)]/parent::td/following-sibling::td[1]/a")
                        page_count += 1
                        next_page_link.click()
                        self.wait.until(EC.staleness_of(primeiro_item_da_pagina))
                        time.sleep(1)
                    except NoSuchElementException:
                        self.on_progress(">>> Fim da paginação.")
                        break

            if self.selected_employers_map and not self.empregadores_encontrados:
                raise Exception("Nenhum empregador selecionado foi encontrado no filtro.")

            self.on_progress(">>> Clicando em 'Confirmar' no filtro...")
            self.driver.find_element(By.ID, "btnConfirmar_txt").click()
            self.driver.switch_to.default_content()

            self.on_progress(">>> Aguardando e clicando em 'Gerar' para solicitar o relatório...")
            retries = 3
            while retries > 0:
                try:
                    self.wait.until(EC.element_to_be_clickable((By.ID, "btnGerar_txt"))).click()
                    self.on_progress(">>> Botão 'Gerar' clicado com sucesso.")
                    break
                except StaleElementReferenceException:
                    retries -= 1
                    self.on_progress(f">>> AVISO: Elemento 'Gerar' ficou obsoleto. Tentando novamente ({retries} tentativas restantes)...")
                    time.sleep(0.5)
            if retries == 0:
                raise Exception("Não foi possível clicar no botão 'Gerar' após múltiplas tentativas.")

        except Exception as e:
            self.cleanup(f"Falha na automação: {str(e)}")
            return

        self.on_progress("\n>>> SUCESSO! Relatório (167) solicitado.")
        self.on_progress(">>> O navegador permanecerá aberto para sua interação.")
        self.on_finish()


class FuncaoRelatorioLiquidadosWorker(BaseFuncaoWorker):
    def __init__(
        self,
        usuario,
        senha,
        data_inicial,
        data_final,
        selected_employers,
        on_progress=print,
        on_finish=lambda: None,
        on_error=print
    ):
        super().__init__(
            usuario, senha, data_inicial, data_final, on_progress, on_finish, on_error
        )
        self.selected_employers_map = {_normalize_string(item['desc']): item for item in selected_employers}
        self.selected_employers_codes = {item['codigo'] for item in selected_employers if item['codigo']}
        self.empregadores_encontrados = set()

    def run(self):
        if not self.login_and_get_session():
            self.cleanup("Falha no Login ou captura de sessão.")
            return

        try:
            url_relatorio_liquidados = (
                f"https://cc.netcapital.com.br/WebSIC/MenuWeb/operacional/RequisicaoRelatorio/UI.QC.Rel.aspx"
                f"?codsist=1012&codkit=164&codinst=1&FISession={self.fi_session_id}"
            )
            self.driver.get(url_relatorio_liquidados)
            self.on_progress(">>> Acessando a página do Relatório de Liquidados (164)...")
            self.on_progress(">>> Preenchendo Data Inicial e Final...")

            data_inicial_formatada = format_date_to_ddmmyyyy(self.data_inicial)
            data_final_formatada = format_date_to_ddmmyyyy(self.data_final)
            self.on_progress(f">>> Formatando datas para: {data_inicial_formatada} - {data_final_formatada}")


            self.wait.until(EC.visibility_of_element_located((By.ID, "ctl00_Cph_ucVar_ucVarU_dl_ctl00_uc_ucPeriodoMovimento_UCDTINI_E_Data_CAMPO"))).send_keys(data_inicial_formatada)
            self.wait.until(EC.visibility_of_element_located((By.ID, "ctl00_Cph_ucVar_ucVarU_dl_ctl00_uc_ucPeriodoMovimento_UCDTFIM_E_Data_CAMPO"))).send_keys(data_final_formatada)

            self.on_progress(">>> Movendo todos os históricos...")
            self.wait.until(EC.element_to_be_clickable((By.ID, "ctl00_Cph_ucVar_ucVarU_dl_ctl00_uc_ucHistoricos_lstHistoricos_btnMoverTodosParaDestino"))).click()

            time.sleep(1)

            self.on_progress(">>> Selecionando formato de entrega para EXCEL...")
            Select(self.wait.until(EC.presence_of_element_located((By.ID, "ctl00_Cph_ucReq_ucEntr_RQFMTARQ_CAMPO")))).select_by_value("E")

            time.sleep(1)


            self.on_progress(">>> Abrindo Filtro Adicional (tentando por 5 min a cada 15s)...")
            filtro_button_id = "btnFiltro_txt"
            iframe_tag_name = "iframe"
            timeout_loop = 300
            intervalo_loop = 15
            start_time_loop = time.time()
            iframe_encontrado = False

            while (time.time() - start_time_loop) < timeout_loop:
                try:
                    filtro_button = self.wait.until(EC.element_to_be_clickable((By.ID, filtro_button_id)))
                    self.driver.execute_script("arguments[0].click();", filtro_button)
                    self.on_progress(">>> Botão de filtro clicado. Verificando o iframe...")

                    short_wait = WebDriverWait(self.driver, 2)
                    short_wait.until(EC.frame_to_be_available_and_switch_to_it((By.TAG_NAME, iframe_tag_name)))

                    self.on_progress(">>> Iframe encontrado! Continuando a tarefa...")
                    iframe_encontrado = True
                    break
                except TimeoutException:
                    self.on_progress(f">>> Iframe não apareceu. Aguardando {intervalo_loop}s para tentar novamente...")
                    try:
                        self.driver.switch_to.default_content()
                    except: pass
                    time.sleep(max(0, intervalo_loop - 2))
                except Exception as e:
                    self.on_progress(f">>> AVISO: Erro ao tentar clicar no filtro: {e}. Aguardando {intervalo_loop}s...")
                    try:
                        self.driver.switch_to.default_content()
                    except: pass
                    time.sleep(intervalo_loop)

            if not iframe_encontrado:
                raise Exception("ERRO: O iframe do Filtro Adicional não apareceu após 5 minutos.")


            self.on_progress(">>> Foco mudou para a janela de filtro (iframe).")
            self.on_progress(">>> Selecionando filtro por 'EMPREGADOR'...")
            self.wait.until(EC.element_to_be_clickable((By.XPATH, "//option[@value='TORG4']"))).click()

            ordem_dropdown_id_liq = "ctl00_Cph_ucFp_tcFp_abaFpLst_ucFpLst_cboOrdem_CAMPO"
            self.on_progress(">>> Aguardando opções de ordenação carregarem...")
            self.wait.until(EC.presence_of_element_located((By.XPATH, f"//select[@id='{ordem_dropdown_id_liq}']/option[@value='O4DESCR']")))

            self.on_progress(">>> Ordenando por 'Descrição'...")
            Select(self.driver.find_element(By.ID, ordem_dropdown_id_liq)).select_by_value("O4DESCR")

            time.sleep(1)

            if not self.selected_employers_map:
                self.on_progress(">>> Nenhum empregador selecionado, clicando em 'Confirmar'.")
            else:
                self.on_progress(">>> Iniciando seleção de empregadores no filtro...")
                page_count = 1
                while True:
                    self.on_progress(f">>> Lendo página {page_count} do filtro...")
                    rows = self.wait.until(EC.presence_of_all_elements_located((By.XPATH, "//tr[@class='normal' or @class='alternate fundorowalternado']")))
                    try:
                        primeiro_item_da_pagina = rows[0]
                    except IndexError:
                        break

                    for row in rows:
                        try:
                            cols = row.find_elements(By.TAG_NAME, "td")
                            site_code = cols[0].get_attribute('textContent').strip()
                            site_desc_normalized = _normalize_string(cols[1].get_attribute('textContent'))

                            if (site_desc_normalized in self.selected_employers_map) or (site_code and site_code in self.selected_employers_codes):
                                checkbox = row.find_element(By.XPATH, ".//input[@type='checkbox']")
                                if not checkbox.is_selected():
                                    checkbox.click()
                                    original_desc = "N/A"
                                    if site_desc_normalized in self.selected_employers_map:
                                        original_desc = self.selected_employers_map[site_desc_normalized]['desc']

                                    self.on_progress(f">>> SELECIONADO: [{site_code}] {original_desc}")

                                self.empregadores_encontrados.add(site_desc_normalized)
                                if site_code: self.empregadores_encontrados.add(site_code)
                        except Exception:
                            continue


                    found_descs = {item for item in self.empregadores_encontrados if item in self.selected_employers_map}
                    for item in self.empregadores_encontrados:
                        if item in self.selected_employers_codes:
                            for desc, data in self.selected_employers_map.items():
                                if data['codigo'] == item: found_descs.add(desc)

                    if len(found_descs) == len(self.selected_employers_map):
                         self.on_progress(">>> Todos os empregadores foram selecionados.")
                         break

                    try:
                        next_page_link = self.driver.find_element(By.XPATH, "//td[@colspan='3']//table//span[not(ancestor::a)]/parent::td/following-sibling::td[1]/a")
                        page_count += 1
                        next_page_link.click()
                        self.wait.until(EC.staleness_of(primeiro_item_da_pagina))
                        time.sleep(1)
                    except NoSuchElementException:
                        self.on_progress(">>> Fim da paginação.")
                        break

            if self.selected_employers_map and not self.empregadores_encontrados:
                raise Exception("Nenhum empregador selecionado foi encontrado no filtro.")

            self.on_progress(">>> Clicando em 'Confirmar' no filtro...")
            self.driver.find_element(By.ID, "btnConfirmar_txt").click()
            self.driver.switch_to.default_content()

            self.on_progress(">>> Aguardando e clicando em 'Gerar' para solicitar o relatório...")
            retries = 3
            while retries > 0:
                try:
                    self.wait.until(EC.element_to_be_clickable((By.ID, "btnGerar_txt"))).click()
                    self.on_progress(">>> Botão 'Gerar' clicado com sucesso.")
                    break
                except StaleElementReferenceException:
                    retries -= 1
                    self.on_progress(f">>> AVISO: Elemento 'Gerar' ficou obsoleto. Tentando novamente ({retries} tentativas restantes)...")
                    time.sleep(0.5)
            if retries == 0:
                raise Exception("Não foi possível clicar no botão 'Gerar' após múltiplas tentativas.")

        except Exception as e:
            self.cleanup(f"Falha na automação: {str(e)}")
            return

        self.on_progress("\n>>> SUCESSO! Relatório (164) solicitado.")
        self.on_progress(">>> O navegador permanecerá aberto para sua interação.")
        self.on_finish()