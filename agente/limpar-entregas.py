#!/usr/bin/env python3
"""
limpar-entregas.py — manda para a quarentena os arquivos soltos que o
assistente deixou em ~/Downloads.

Por que quarentena e não rm: nada é apagado de vez. Tudo vai para
~/.maestral/quarentena com manifesto (origem, hash, motivo, prazo) e pode
voltar com:

    python3 ~/Downloads/1-agente/quarentena.py restaurar Q-00XX

O que ele NUNCA toca:
  • pastas (só arquivos soltos, um nível)
  • ~/Downloads/1-agente/          <- é o agente que roda
  • ~/Downloads/agente-de-integracao-cerebral-63a50/   <- é o projeto
  • qualquer arquivo que não esteja na lista abaixo

Uso:
    python3 limpar-entregas.py            # mostra o que faria, não move
    python3 limpar-entregas.py --aplicar  # move para a quarentena
"""

import os
import sys

DOWNLOADS = os.path.expanduser("~/Downloads")

# arquivos que o assistente extraiu dos zips em ~/Downloads
SOLTOS = {
    # agente
    "agente.py",
    "chapeus.py",
    "embutidos.py",
    "ferramentas.py",
    "propostas.py",
    "quarentena.py",
    "gera-embutidos.py",
    "servidor.py",
    # app
    "AgenteLocal.tsx",
    "AgentChat.tsx",
    "Layout.tsx",
    "MapEditor.tsx",
    "aiAgent.ts",
    # chapéus
    "arquivo-vivo.md",
    "braco-motor.md",
    "incubadora-criativa.md",
    "nucleo-racional.md",
    "radar-de-captura.md",
    "radar-de-erros.md",
}

# Zips que EU entreguei (nome exato). Qualquer outro .zip fica onde está:
# eu não sei o que tem dentro, e zip de outra pessoa não é meu para mover.
ZIPS_ENTREGUES = {
    "layout-e-textos.zip",
    "chat-fixo.zip",
    "tudo-21-12.zip",
    "entrega-21-12.zip",
    "quarentena-ligada.zip",
    "correcao-mentira.zip",
    "ferramentas-fix.zip",
    "restaurar-tela.zip",
    "chapeus-linguagem.zip",
    "agente-insiste.zip",
    "caminho-e-pastas.zip",
    "trava-numeros.zip",
    "nucleo-novo.zip",
    "linguagem-interface.zip",
    "linguagem-delegacoes.zip",
}

PASTAS_INTOCAVEIS = {
    os.path.expanduser("~/Downloads/1-agente"),
    os.path.expanduser("~/Downloads/agente-de-integracao-cerebral-63a50"),
}


def achar_quarentena() -> str | None:
    """Onde está o quarentena.py nesta máquina."""
    candidatos = [
        os.path.expanduser("~/Downloads/1-agente/quarentena.py"),
        os.path.expanduser("~/Downloads/agente-de-integracao-cerebral-63a50/agente/quarentena.py"),
        os.path.expanduser("~/.maestral/quarentena.py"),
    ]
    for c in candidatos:
        if os.path.exists(c):
            return os.path.dirname(c)
    return None


def alvos() -> list[str]:
    """Os arquivos que podem ir. Só arquivos soltos, um nível."""
    if not os.path.isdir(DOWNLOADS):
        return []

    achados = []
    for nome in sorted(os.listdir(DOWNLOADS)):
        caminho = os.path.join(DOWNLOADS, nome)
        if not os.path.isfile(caminho):
            continue
        if os.path.islink(caminho):
            continue
        # .zip só se for um que eu entreguei, pelo nome exato
        if nome in ZIPS_ENTREGUES or nome in SOLTOS:
            achados.append(caminho)
    return achados


def main() -> None:
    aplicar = "--aplicar" in sys.argv

    lista = alvos()
    if not lista:
        print("Nada para limpar: ~/Downloads já está sem os arquivos da entrega.")
        return

    print(f"{len(lista)} arquivo(s) para mandar à quarentena:\n")
    for c in lista:
        try:
            kb = os.path.getsize(c) / 1024
            print(f"  {os.path.basename(c):42} {kb:8.1f} KB")
        except OSError:
            print(f"  {os.path.basename(c):42} (ilegível)")

    if not aplicar:
        print("\nNada foi movido. Para mover de verdade:")
        print("    python3 limpar-entregas.py --aplicar")
        return

    pasta = achar_quarentena()
    if not pasta:
        print("\nNão achei o quarentena.py. Ele fica em ~/Downloads/1-agente/.")
        print("Sem ele, nada é movido — e nada é apagado.")
        return

    sys.path.insert(0, pasta)
    try:
        import quarentena
    except Exception as e:
        print(f"\nNão consegui carregar o quarentena.py de {pasta}: {e}")
        return

    print()
    movidos = 0
    for c in lista:
        resultado = quarentena.mover(c, "arquivo de entrega já aplicado no projeto", 30)
        if "erro" in resultado:
            print(f"  FALHOU  {os.path.basename(c)}: {resultado['erro']}")
        else:
            movidos += 1
            print(f"  {resultado['id']}  {os.path.basename(c)}  -> quarentena")

    print(f"\n{movidos} de {len(lista)} foram para a quarentena (30 dias).")
    print("Para devolver um deles:")
    print("    python3 ~/Downloads/1-agente/quarentena.py restaurar Q-0001")


if __name__ == "__main__":
    main()
