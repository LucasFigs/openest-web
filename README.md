<div align="center">

<img src="src/assets/images/LOGO.png" alt="Logo do Openest" width="96" />
<br /><br />
<img src="src/assets/images/NOME.png" alt="Openest" width="280" />

### Conexões reais, sem julgamentos.

Plataforma web de conexões sociais para casais e indivíduos maiores de 18 anos,<br />
construída com foco em **segurança**, **discrição** e **autenticidade**.

<br />

![React](https://img.shields.io/badge/React-19-8b5cf6?style=for-the-badge&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-8b5cf6?style=for-the-badge&logo=vite&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-tempo_real-8b5cf6?style=for-the-badge&logo=socketdotio&logoColor=white)
![Cypress](https://img.shields.io/badge/Cypress-E2E-8b5cf6?style=for-the-badge&logo=cypress&logoColor=white)
![Status](https://img.shields.io/badge/status-beta_1.0.4-a855f7?style=for-the-badge)

[Sobre](#-sobre) · [Funcionalidades](#-funcionalidades) · [Arquitetura](#-arquitetura) · [Como rodar](#-como-rodar) · [Testes](#-testes) · [Equipe](#-equipe)

</div>

---

## 💜 Sobre

O **Openest** é o front-end web da plataforma Openest: um espaço para casais e indivíduos se conhecerem com controle total sobre a própria privacidade.
O produto parte de três princípios:

| | Princípio | Na prática |
|---|---|---|
| 🛡️ | **Segurança** | Perfis verificados, denúncia de usuários e painel de moderação |
| 🕶️ | **Discrição** | Modo Discreto, controle de quem vê o perfil e política de tolerância zero para exposição |
| 🤝 | **Autenticidade** | Perfis com galeria de fotos, interesses e status de relacionamento |

O uso é restrito a maiores de 18 anos, e o tratamento de dados segue a **LGPD (Lei nº 13.709/2018)**. Os Termos de Uso e a Política de Privacidade estão disponíveis dentro do app.

## ✨ Funcionalidades

**Conta e perfil**
- Cadastro em 3 etapas (acesso, dados pessoais e foto), com perfil de **indivíduo** ou **casal**
- Login com JWT e recuperação de senha por e-mail
- Edição de perfil com **galeria de fotos ordenável**
- Exclusão de conta e troca de senha nas configurações

**Descoberta e match**
- Tela **Discovery** com cards de perfis, curtir ou passar e selo de **perfil verificado**
- **Filtros** por distância máxima, faixa etária, interesses e status de relacionamento
- Popup de **match** quando o interesse é recíproco
- **Denúncia** de perfis direto do card

**Chat em tempo real** (Socket.IO)
- Mensagens instantâneas com **checks de entrega e leitura**
- Envio de **imagens e GIFs**, inclusive os recebidos do app mobile
- Responder e apagar mensagens
- **Toast de notificação** para nova mensagem e novo match

**Encontros**
- Agendamento de encontros a partir do chat
- Agenda de **Eventos** com data, local e status, com filtro e botão de **adicionar ao Google Agenda**
- Atualizações otimistas (*optimistic UI*) nos convites

**Privacidade**
- **Modo Discreto** salvo na conta, que controla a visibilidade do perfil
- Preferências de notificação de match e de mensagem

**Administração**
- **Painel de controle** com crescimento dos últimos 7 dias, matches realizados e distribuição de denúncias (Recharts)

## 🧱 Stack

| Camada | Tecnologias |
|---|---|
| Interface | React 19, React Router 7, Framer Motion, Lucide Icons |
| Comunicação | Axios (REST com token JWT) e Socket.IO Client (tempo real) |
| Gráficos e feedback | Recharts e React Hot Toast |
| Build e qualidade | Vite 8 e ESLint 9 |
| Testes | Cypress 15 (E2E) |

## 🗺️ Arquitetura

O Openest é dividido em repositórios. Este é o cliente web, que conversa com a API REST e recebe eventos em tempo real pelo Socket.IO:

```mermaid
flowchart LR
    W["🖥️ openest-web<br/>React + Vite"] -- "REST /api (JWT)" --> A["⚙️ openest-api<br/>Node.js"]
    M["📱 openest-mobile"] -- "REST /api (JWT)" --> A
    W <-- "Socket.IO<br/>mensagens · matches" --> A
    M <-- "Socket.IO" --> A
    A --> D[("🗄️ Banco de dados")]
```

| Repositório | Papel |
|---|---|
| [openest-web](https://github.com/LucasFigs/openest-web) | Cliente web (este repositório) |
| [openest-api](https://github.com/LucasFigs/openest-api) | Backend: API REST e Socket.IO |
| [openest-docs](https://github.com/LucasFigs/openest-docs) | Documentação do projeto |

### Rotas da aplicação

| Rota | Acesso | Tela |
|---|---|---|
| `/welcome`, `/login`, `/register`, `/recovery` | Público | Boas-vindas, login, cadastro e recuperação de senha |
| `/termos-de-uso`, `/politica-de-privacidade` | Público | Documentos legais |
| `/discovery` | Logado | Descoberta de perfis |
| `/chat/:conversationId?` | Logado | Conversas |
| `/events` | Logado | Agenda de encontros |
| `/edit-profile`, `/settings` | Logado | Perfil e configurações |
| `/admin` | Administrador | Painel de controle |

### Estrutura de pastas

```
src/
├── pages/          telas (Discovery, Chat, Events, Register, Admin, Settings...)
├── components/     componentes reutilizáveis (Filters, MatchPopup, ReportModal...)
├── contexts/       AuthContext: sessão e token
├── hooks/          useChat: mensagens e envio de mídia
├── services/       api.js (Axios), socket.js (Socket.IO), auth, user, recovery
└── assets/         logos, imagens e sons
cypress/
└── e2e/            testes ponta a ponta
```

## 🚀 Como rodar

**Pré-requisitos:** Node.js 20+ e a [openest-api](https://github.com/LucasFigs/openest-api) rodando em `http://localhost:3000`.

```bash
# 1. Clone o repositório
git clone https://github.com/LucasFigs/openest-web.git
cd openest-web

# 2. Instale as dependências
npm install

# 3. Suba o servidor de desenvolvimento
npm run dev
```

Acesse **http://localhost:5173**.

> O endereço da API está em `src/services/api.js` e o do Socket.IO em `src/services/socket.js`.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento com hot reload |
| `npm run build` | Build de produção em `dist/` |
| `npm run preview` | Serve o build localmente |
| `npm run lint` | Análise estática com ESLint |

## 🧪 Testes

Os testes ponta a ponta usam **Cypress** e cobrem os fluxos principais da aplicação:

| Suíte | Fluxo testado |
|---|---|
| `autenticacao` | Login, logout e sessão |
| `validacoes-form` | Validações do cadastro |
| `perfil` e `upload-foto` | Edição de perfil e galeria |
| `descoberta` e `busca-match` | Discovery, filtros e match |
| `chat` | Envio e recebimento de mensagens |
| `modo-discreto` | Privacidade do perfil |
| `admin` | Painel de controle |
| `integracao` | Fluxo completo entre telas |

Com a API e o front rodando:

```bash
npx cypress open    # modo interativo
npx cypress run     # modo headless
```

## 👥 Equipe

| | |
|---|---|
| **Lucas Figueredo** | [@LucasFigs](https://github.com/LucasFigs) |
| **Eduardo Dourado** | [@edudouraado](https://github.com/edudouraado) |
| **Ariel Sousa Dias** | |
| **Leandro Soares Coelho** | |

<div align="center">
<br />
<sub>Feito em Fortaleza, CE, com liberdade e sigilo. 💜</sub>
</div>
