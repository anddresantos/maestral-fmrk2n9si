# Agente local — versão de 20/12 11:20

Três mudanças desde a versão da manhã. Leia antes de subir.

## 1. A página no Safari (novo)
Acabou o curl. Com o agente rodando, abra:

    http://127.0.0.1:8091/

Digite a pergunta e clique em **Perguntar** (ou ⌘ + Enter).
A resposta mostra: chapéu escolhido, texto, rodadas, tempo e ferramentas usadas.
Nada é apagado — só leitura.

## 2. A regra de apagar, corrigida
O defeito: ele recomendou apagar o rider do Fresno porque "não há informações
sobre sua importância". Regra errada — o que não conhece, mandava jogar fora.

Agora:
  - "não sei para que serve" vira "o que é este arquivo?", nunca "pode apagar"
  - .docx, .xlsx, .numbers, .pdf, .pages, .key NUNCA recebem recomendação de apagar
  - instalador (.dmg, .pkg, .zip) tem destino previsível: quarentena depois de instalado
  - o risco de apagar documento é ALTO, não baixo

## 3. Não morre mais ao fechar a janela (opcional, ver abaixo)
O plist br.com.maestral.agente.plist transforma o agente em serviço, igual ao
PocketBase. Sobe sozinho ao ligar o Mac, não tem janela, reinicia se cair.

===========================================================
INSTALAÇÃO — passo a passo
===========================================================

### Passo 1 — guardar os arquivos no lugar certo
O serviço espera os arquivos em ~/Downloads/1-agente/.
Se você descompactou em outro lugar, mover:

    mkdir -p ~/Downloads/1-agente
    cd ~/Downloads && cp -v agente.py chapeus.py ferramentas.py ~/Downloads/1-agente/

Se o agente já está rodando numa janela, pare antes (Ctrl+C nessa janela).

### Passo 2 — testar à mão primeiro (importante)
Sempre teste antes de virar serviço:

    cd ~/Downloads/1-agente && python3 agente.py

Deve aparecer:
    agente no ar em http://127.0.0.1:8091
      abra no navegador: http://127.0.0.1:8091/

Abra a URL no Safari. Se a página aparecer e responder, Ctrl+C e vá ao passo 3.
Se der erro, PARE aqui e me mande o texto que apareceu.

### Passo 3 — virar serviço
    cp ~/Downloads/br.com.maestral.agente.plist ~/Library/LaunchAgents/
    chmod 644 ~/Library/LaunchAgents/br.com.maestral.agente.plist

Se o arquivo vier com marca de "baixado da internet", remova:
    xattr -d com.apple.quarantine ~/Library/LaunchAgents/br.com.maestral.agente.plist 2>/dev/null

    launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/br.com.maestral.agente.plist

### Passo 4 — conferir
    launchctl list | grep maestral

Devem aparecer TRÊS linhas:
    PID  -1  br.com.maestral.agente     <- novo
    PID   0  br.com.maestral.pocketbase
    -     0  br.com.maestral.backup

Teste a página de novo: http://127.0.0.1:8091/
Ela tem de abrir sem nenhuma janela de terminal aberta.

### Comandos do serviço
    parar:     launchctl bootout gui/$(id -u)/br.com.maestral.agente
    subir:     launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/br.com.maestral.agente.plist
    reiniciar: launchctl kickstart -k gui/$(id -u)/br.com.maestral.agente
    log:       tail -30 ~/Library/Logs/maestral-agente.log

### Se o serviço não subir
Leia o log:
    tail -30 ~/Library/Logs/maestral-agente.log

Causa mais comum: o Python não está no caminho do plist. Confira qual é o seu:
    which python3

Se for diferente de /Library/Frameworks/Python.framework/Versions/3.15/bin/python3,
edite a linha ProgramArguments do plist com o caminho certo.
