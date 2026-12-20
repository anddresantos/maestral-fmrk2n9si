# Modelfile no repositório — 20/12/2026

## Por que isto importa

O system prompt do motor **não está em nenhum código do projeto**.
`src/services/motorOllama.ts` só repassa `messages` para `POST /api/chat`, e
`src/pages/Motor.tsx` empilha apenas `role: user` e `role: assistant`.

Sem este arquivo, o modelo não tem instrução nenhuma.

Ele existia só como arquivo solto na pasta Downloads — a mesma que foi apagada
em 20/12 às 10h49. Foi recuperado porque havia cópia. Todo o resto do projeto
é reconstruível a partir do repositório; isto não era.
