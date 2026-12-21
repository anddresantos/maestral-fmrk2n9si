#!/usr/bin/env python3
"""
gera-embutidos.py — regera embutidos.py a partir dos .md em chapeus/.

Por que existe: embutidos.py é o fallback que sobe quando a pasta chapeus/
está vazia ou ausente. Se ele divergir dos .md, o agente responde com um
prompt velho sem ninguém notar (foi o que aconteceu em 21/12: o fallback
ainda dizia "a quarentena não foi construída" muito depois de existir).

Regra: edite o .md, nunca o embutidos.py. Depois rode:

    python3 gera-embutidos.py
"""

import json

import chapeus


def main() -> None:
    linhas = [
        '"""',
        'embutidos.py — os chapéus de reserva, usados só quando a pasta chapeus/',
        'não tem nenhum .md válido.',
        '',
        'GERADO a partir dos .md em chapeus/. Não edite à mão: edite o .md e rode',
        '    python3 gera-embutidos.py',
        '"""',
        '',
        'CHAPEUS = {',
    ]

    for nome, c in chapeus.CHAPEUS.items():
        linhas.append(f'    {json.dumps(nome, ensure_ascii=False)}: {{')
        linhas.append(f'        "funcao": {json.dumps(c["funcao"], ensure_ascii=False)},')
        linhas.append(f'        "ferramentas": {json.dumps(c["ferramentas"], ensure_ascii=False)},')
        linhas.append(f'        "instrucao": {json.dumps(c["instrucao"], ensure_ascii=False)},')
        linhas.append('    },')

    linhas.append('}')
    with open('embutidos.py', 'w', encoding='utf-8') as f:
        f.write("\n".join(linhas) + "\n")

    print(f"embutidos.py regerado com {len(chapeus.CHAPEUS)} chapéus.")


if __name__ == "__main__":
    main()
