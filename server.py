import eventlet
eventlet.monkey_patch()

import threading
from flask import Flask, render_template, request, jsonify
from flask_socketio import SocketIO, emit
import os
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__,
            static_folder="web_frontend",
            template_folder="web_frontend")
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'seu_mordomo_secreto!')
socketio = SocketIO(app, async_mode='eventlet', cors_allowed_origins="*")

workers_awaiting_2fa = {}

@app.route('/login')
def login():
    return render_template('login.html')

@app.route('/')
def index():
    return render_template('index.html')

@socketio.on('execute_task')
def handle_execute_task(data):
    sid = request.sid
    site = data.get('site')
    tipo_tarefa = data.get('tipo_tarefa')

    print(f"[{sid}] Recebida tarefa: Site='{site}', Tipo='{tipo_tarefa}', Dados={data}")

    def on_progress(message):
        socketio.emit('log_update', {'message': message, 'site': site}, to=sid)

    def on_finish():
        socketio.emit('log_update', {'message': 'Tarefa finalizada com SUCESSO!', 'site': site, 'level': 'success'}, to=sid)

    def on_error(error_message):
        socketio.emit('log_update', {'message': error_message, 'site': site, 'level': 'error'}, to=sid)

    try:
        worker = None

        if site == 'Front':
            from automation_backend.front import FrontWorker
            worker = FrontWorker(
                usuario=data.get('user'),
                senha=data.get('pass'),
                convenio=data.get('convenio'),
                consignataria=data.get('consignataria'),
                fundo=data.get('fundo'),
                on_progress=on_progress,
                on_finish=on_finish,
                on_error=on_error
            )

        elif site == 'Credbase':
            from automation_backend.credbase import CredbaseWorker

            def on_2fa_required():
                print(f"[{sid}] Credbase está pedindo 2FA.")
                socketio.emit('request_2fa', {'site': 'Credbase'}, to=sid)

            worker = CredbaseWorker(
                usuario=data.get('user'),
                senha=data.get('pass'),
                convenio=data.get('convenio'),
                on_progress=on_progress,
                on_finish=on_finish,
                on_error=on_error,
                on_2fa_required=on_2fa_required
            )
            workers_awaiting_2fa[sid] = worker

        elif site == 'Dig':
            from automation_backend.dig import DigWorker
            worker = DigWorker(
                usuario=data.get('user'),
                senha=data.get('pass'),
                convenio=data.get('convenio'),
                on_progress=on_progress,
                on_finish=on_finish,
                on_error=on_error
            )

        elif site == 'Funcao':
             from automation_backend.funcao import FuncaoRelatorioPrincipalWorker, FuncaoRelatorioLiquidadosWorker
             selected_employers = data.get('selected_employers', [])

             if tipo_tarefa == 'RelatorioPrincipal':
                 worker = FuncaoRelatorioPrincipalWorker(
                     usuario=data.get('user'),
                     senha=data.get('pass'),
                     data_inicial=data.get('data_ini'),
                     data_final=data.get('data_fim'),
                     selected_employers=selected_employers,
                     on_progress=on_progress,
                     on_finish=on_finish,
                     on_error=on_error
                 )
             elif tipo_tarefa == 'RelatorioLiquidados':
                 worker = FuncaoRelatorioLiquidadosWorker(
                     usuario=data.get('user'),
                     senha=data.get('pass'),
                     data_inicial=data.get('data_ini'),
                     data_final=data.get('data_fim'),
                     selected_employers=selected_employers,
                     on_progress=on_progress,
                     on_finish=on_finish,
                     on_error=on_error
                 )
             elif tipo_tarefa == 'Ambos':
                 
                 def run_funcao_ambos_sequencial(principal_data, liquidados_data, employers_data, user, pw):
                     
                     def on_progress_wrapper_principal(message):
                         socketio.emit('log_update', {'message': f"{message}", 'site': 'Funcao [Principal]'}, to=sid)
                     def on_finish_wrapper_principal():
                         socketio.emit('log_update', {'message': 'Relatório Principal finalizado com SUCESSO!', 'site': 'Funcao [Principal]', 'level': 'success'}, to=sid)
                     def on_error_wrapper_principal(error_message):
                         socketio.emit('log_update', {'message': f"{error_message}", 'site': 'Funcao [Principal]', 'level': 'error'}, to=sid)

                     def on_progress_wrapper_liquidados(message):
                         socketio.emit('log_update', {'message': f"{message}", 'site': 'Funcao [Liquidados]'}, to=sid)
                     def on_finish_wrapper_liquidados():
                         socketio.emit('log_update', {'message': 'Relatório de Liquidados finalizado com SUCESSO!', 'site': 'Funcao [Liquidados]', 'level': 'success'}, to=sid)
                     def on_error_wrapper_liquidados(error_message):
                         socketio.emit('log_update', {'message': f"{error_message}", 'site': 'Funcao [Liquidados]', 'level': 'error'}, to=sid)

                     on_progress(">>> [Funcao - Ambos] Iniciando Etapa 1/2: Relatório Principal...")
                     worker_principal = FuncaoRelatorioPrincipalWorker(
                         usuario=user,
                         senha=pw,
                         data_inicial=principal_data['ini'],
                         data_final=principal_data['fim'],
                         selected_employers=employers_data,
                         on_progress=on_progress_wrapper_principal,
                         on_finish=on_finish_wrapper_principal,
                         on_error=on_error_wrapper_principal
                     )
                     worker_principal.run()
                     
                     on_progress(">>> [Funcao - Ambos] Pausa de 10s antes de iniciar a próxima tarefa...")
                     eventlet.sleep(10)

                     on_progress(">>> [Funcao - Ambos] Iniciando Etapa 2/2: Relatório de Liquidados...")
                     worker_liquidados = FuncaoRelatorioLiquidadosWorker(
                         usuario=user,
                         senha=pw,
                         data_inicial=liquidados_data['ini'],
                         data_final=liquidados_data['fim'],
                         selected_employers=employers_data,
                         on_progress=on_progress_wrapper_liquidados,
                         on_finish=on_finish_wrapper_liquidados,
                         on_error=on_error_wrapper_liquidados
                     )
                     worker_liquidados.run()
                     
                     on_progress(">>> [Funcao - Ambos] Tarefas sequenciais concluídas.")

                 principal_data = {
                     'ini': data.get('data_ini_principal'),
                     'fim': data.get('data_fim_principal')
                 }
                 liquidados_data = {
                     'ini': data.get('data_ini_liquidados'),
                     'fim': data.get('data_fim_liquidados')
                 }

                 threading.Thread(target=run_funcao_ambos_sequencial, args=(
                     principal_data, 
                     liquidados_data, 
                     selected_employers,
                     data.get('user'),
                     data.get('pass')
                 )).start()
                 
                 worker = None

             else:
                 on_error(f"Tipo de tarefa '{tipo_tarefa}' desconhecido para o site 'Funcao'.")
                 return

        else:
            on_error(f"Site '{site}' desconhecido ou não implementado.")
            return

        if worker:
            threading.Thread(target=worker.run).start()

    except Exception as e:
        on_error(f"Erro crítico ao preparar o worker para '{site}': {e}")


@socketio.on('submit_2fa_code')
def handle_submit_2fa(data):
    sid = request.sid
    code = data.get('code')
    print(f"[{sid}] Recebido código 2FA: {code}")

    worker = workers_awaiting_2fa.pop(sid, None)

    if worker and hasattr(worker, 'submit_two_factor_code'):
        worker.submit_two_factor_code(code)
    else:
        print(f"[{sid}] Nenhum worker encontrado esperando 2FA ou worker inválido.")
        socketio.emit('log_update', {'message': 'Erro: Não foi possível enviar o código 2FA (worker não encontrado).', 'site': 'SISTEMA', 'level': 'error'}, to=sid)


if __name__ == '__main__':
    print("Iniciando servidor Flask em http://127.0.0.1:5000")
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)