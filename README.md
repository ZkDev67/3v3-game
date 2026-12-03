# ARENA 3v3 — projeto inicial Cloudflare

## Estrutura
- `index.html`: versão do jogo com lobby online inicial.
- `worker/`: Worker + Durable Object para criar salas de 6 dígitos, entrar, marcar pronto e sinalizar início.

## Publicação do site (Cloudflare Pages)
1. Crie um repositório GitHub e envie `index.html` para a raiz do repositório.
2. No Cloudflare, abra Workers & Pages > Create > Pages > Connect to Git.
3. Selecione o repositório. Framework preset: None. Build command: deixe vazio. Build output directory: `/` (se o painel não aceitar, use `.`).
4. Faça o deploy.

## Publicação do servidor (Cloudflare Worker)
O Worker fica na pasta `worker/`. Para publicar com Wrangler, use um computador com Node.js instalado:
1. Abra um terminal dentro da pasta `worker/`.
2. Execute `npm install`.
3. Execute `npx wrangler login` e autorize a conta Cloudflare.
4. Execute `npx wrangler deploy`.
5. Copie a URL `workers.dev` exibida e cole no campo URL do servidor Cloudflare dentro do lobby do jogo.

## Estado atual — importante
Esta é a infraestrutura inicial de salas e lobby. Ela ainda NÃO sincroniza a partida em si: movimentação, tiros, dano, construções, bots, eliminações, espectador e respawn ainda precisam ser integrados ao loop de simulação do jogo. Não anunciar o modo online como jogável até essa integração e os testes terminarem.
