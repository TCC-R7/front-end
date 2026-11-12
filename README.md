# R7 Monolito

## Como rodar

1. Instale as dependências do frontend:
   - npm install

2. Instale as dependências do backend:
   - npm install express cors dotenv pg

3. Crie um banco PostgreSQL chamado `recruta`.

4. Configure o arquivo `.env` com um usuário e senha válidos do PostgreSQL. Por exemplo:
   - DATABASE_URL=postgresql://<seu_usuario>:<sua_senha>@localhost:5432/recruta
   - PORT=3001

   Se você não usa o usuário `postgres`, substitua `<seu_usuario>` e `<sua_senha>` pelos dados corretos do seu ambiente.

5. Rode a inicialização do banco:
   - node server/db/init.js

   Para preencher os gráficos com dados demonstrativos distribuídos pelos últimos 12 meses:
   - node server/db/seed-dashboard.js

   Por padrão, os dados são inseridos somente para `empresa-ana`. Para escolher outra empresa, configure `DASHBOARD_SEED_COMPANY_SLUG` antes de executar o comando.

   Usuário padrão de login:
   - E-mail: ana.ribeiro@empresa.com.br
   - Senha: password

   Usuário de teste:
   - E-mail: carlos.mendes@empresa.com.br
   - Senha: password

6. Inicie a API:
   - node server/index.js

7. Inicie o frontend:
   - npm run dev

As análises avulsas e em lote enviam requisições para `POST /match` no serviço configurado em `VITE_MATCHER_URL`.

## Estrutura de banco

O schema está em [server/db/schema.sql](server/db/schema.sql).

### Tabelas
- users
- jobs
- resumes
- activity_logs
