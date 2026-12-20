#!/usr/bin/env python3
"""
servidor.py — serve o app do maestral (pasta dist/) como serviço.

Por que existe: `npx pnpm preview` é servidor de desenvolvimento e morre junto
com a janela do terminal. Este aqui é um servidor de arquivos estático pequeno,
com uma diferença que importa: qualquer endereço que não seja um arquivo real
devolve o index.html. Sem isso, recarregar uma página interna do app (ex:
/mapa) dá 404, porque o roteamento é feito no navegador, não no servidor.

Uso:
  python3 servidor.py
  python3 servidor.py --porta 4173 --pasta dist
"""

import argparse
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import unquote, urlparse

# tipos que o mimetypes do macOS às vezes não conhece
EXTRAS = {
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".svg": "image/svg+xml",
    ".webmanifest": "application/manifest+json",
}

PASTA = "dist"


class Handler(BaseHTTPRequestHandler):
    pasta = PASTA

    def _tipo(self, caminho: str) -> str:
        ext = os.path.splitext(caminho)[1].lower()
        if ext in EXTRAS:
            return EXTRAS[ext]
        return mimetypes.guess_type(caminho)[0] or "application/octet-stream"

    def _entregar(self, completo: str, cache: bool):
        try:
            with open(completo, "rb") as f:
                corpo = f.read()
        except OSError:
            self._erro(500, "não consegui ler o arquivo")
            return
        self.send_response(200)
        self.send_header("Content-Type", self._tipo(completo))
        self.send_header("Content-Length", str(len(corpo)))
        if cache:
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corpo)

    def _erro(self, codigo: int, msg: str):
        corpo = msg.encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_GET(self):
        caminho = unquote(urlparse(self.path).path)
        if caminho == "/":
            caminho = "/index.html"

        # impede sair da pasta do app (../ no endereço)
        alvo = os.path.normpath(os.path.join(self.pasta, caminho.lstrip("/")))
        raiz = os.path.realpath(self.pasta)
        real = os.path.realpath(alvo)

        if real == raiz or real.startswith(raiz + os.sep):
            if os.path.isfile(real):
                # assets com hash no nome podem ficar em cache para sempre
                cache = "/assets/" in caminho.replace(os.sep, "/")
                self._entregar(real, cache)
                return

        # não é arquivo real: rota do app -> index.html
        indice = os.path.join(self.pasta, "index.html")
        if os.path.isfile(indice):
            self._entregar(indice, False)
        else:
            self._erro(404, "dist/index.html não existe. Rode o build primeiro.")

    def do_HEAD(self):
        """Igual ao GET, sem corpo. Alguns clientes perguntam assim."""
        caminho = unquote(urlparse(self.path).path)
        if caminho == "/":
            caminho = "/index.html"
        alvo = os.path.normpath(os.path.join(self.pasta, caminho.lstrip("/")))
        raiz = os.path.realpath(self.pasta)
        real = os.path.realpath(alvo)
        if not (real == raiz or real.startswith(raiz + os.sep)) or not os.path.isfile(real):
            real = os.path.join(self.pasta, "index.html")
        if not os.path.isfile(real):
            self._erro(404, "sem index.html")
            return
        tamanho = os.path.getsize(real)
        self.send_response(200)
        self.send_header("Content-Type", self._tipo(real))
        self.send_header("Content-Length", str(tamanho))
        if "/assets/" in caminho.replace(os.sep, "/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def log_message(self, formato, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), formato % args))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--porta", type=int, default=4173)
    p.add_argument("--pasta", default=PASTA)
    args = p.parse_args()

    if not os.path.isfile(os.path.join(args.pasta, "index.html")):
        print(f"ERRO: não achei {args.pasta}/index.html")
        print("Rode o build antes:  npx pnpm@latest build")
        sys.exit(1)

    Handler.pasta = args.pasta
    servidor = HTTPServer(("127.0.0.1", args.porta), Handler)
    print(f"app no ar em http://127.0.0.1:{args.porta}/")
    print(f"  servindo: {os.path.abspath(args.pasta)}")
    print("Ctrl+C para parar.")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nparado.")


if __name__ == "__main__":
    main()
