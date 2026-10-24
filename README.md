# 🤖 Figurinhas — bot pessoal de WhatsApp

Bot de figurinhas para uso pessoal, rodando em Docker com [Baileys](https://github.com/WhiskeySockets/Baileys). Ele usa **o seu próprio número**, conectado como um dispositivo vinculado (igual ao WhatsApp Web), sem precisar de número reserva.

> ⚠️ **Aviso importante**
> Isso não é a API oficial do WhatsApp. O uso de bibliotecas não oficiais **viola os Termos de Serviço** e existe risco de bloqueio da conta. Para uso pontual, com volume baixo e sem disparos em massa, o risco é pequeno — mas não é zero. Evite usar em grupos grandes, para mandar mensagens a desconhecidos ou em excesso. A sessão fica salva em `data/auth`; trate essa pasta como senha.

---

## Como funciona

- O bot abre uma sessão em **Aparelhos conectados** do seu WhatsApp.
- Seu celular continua funcionando normal; o bot é só mais um dispositivo.
- Sem segundo número, a interface é o chat **“Mensagens para você mesmo”**: você manda a imagem/vídeo/comando para si mesmo e o bot responde ali.
- O bot **só processa mensagens enviadas por você** (`fromMe`), no chat próprio por padrão. Ele não responde a outras pessoas.

---

## Requisitos

- Docker + Docker Compose
- Uma porta livre no host (padrão **3210**; a 3000 costuma estar ocupada por outros serviços)
- Internet para baixar a imagem e para o pareamento

---

## Instalação

```bash
git clone git@github.com:SamMace/sticker-bot.git
cd sticker-bot

cp .env.example .env
nano .env          # ajuste DEFAULT_AUTHOR, DASHBOARD_PORT etc.

./scripts/up.sh
```

Se preferir copiar por `scp`, envie a pasta para o servidor e rode `./scripts/up.sh` lá dentro.

O script cria `./data`, sobe o container e mostra a URL do painel.

Se o container não conseguir escrever em `data/`:

```bash
sudo chown -R 1000:1000 data
docker compose restart
```

---

## Pareamento

Abra no navegador:

```
http://<ip-do-servidor>:3210/
```

Você tem duas opções:

1. **QR code** — clique em **Gerar novo QR agora** e escaneie imediatamente (o código expira em ~20 s).
2. **Código de pareamento** — digite o número (DDI + DDD + número, só dígitos) no painel e use o código de 8 caracteres em *Aparelhos conectados → Conectar com número de telefone*.

Também dá para definir `PAIRING_NUMBER` no `.env` para o bot gerar o código automaticamente no primeiro QR.

Depois de conectar, a sessão fica em `data/auth` e sobrevive a reinícios.

> **Limite do WhatsApp:** cada conta pode ter no máximo **4 dispositivos vinculados**. Se o pareamento falhar, remova um aparelho antigo em *Aparelhos conectados*.

---

## Ligar e desligar

O painel tem um botão **Desligar bot** (e **Ligar bot** quando estiver desligado):

- **Desligar** encerra a conexão com o WhatsApp e impede reconexões. O painel continua no ar.
- **Ligar** recria a conexão e reaproveita a sessão salva; se não houver sessão, mostra o QR.

Isso não para o container — é um desligamento lógico do bot. Para parar o container:

```bash
docker compose stop
```

---

## Uso

Abra a conversa **“Mensagens para você mesmo”** e mande:

```
!help
```

Para criar figurinha, envie uma imagem/vídeo **com o comando na legenda**:

```
!s
```

ou responda a uma mídia com `!s`. Exemplos:

```
!s crop
!s pack=Meu Pacote author=Sam
!take pack=Novo Pacote
!ttp bom dia
!brat olá mundo
!attp figurinha
!smeme quando o café | acaba
!emoji 😎
!emojimix 😀 😎
!qc texto da citação
```

---

## Comandos

### Figurinhas

| Comando | O que faz |
|---|---|
| `!s` / `!sticker` / `!fig` | Imagem/GIF/vídeo → figurinha. Flags: `crop`, `fit`, `pack=`, `author=` |
| `!s2` | Atalho para recorte quadrado (`crop`) |
| `!sc` / `!circle` | Recorte circular (imagem estática) |
| `!take` / `!roubar` | Copia uma figurinha trocando pacote/autor |
| `!emoji 😎` | Emoji → figurinha |
| `!emojimix 😀 😎` | Mistura dois emojis (Emoji Kitchen, com fallback local) |
| `!smeme cima \| baixo` | Texto de meme em cima de uma imagem |
| `!qc texto` | Cartão de citação em figurinha |
| `!surl <url>` | Figurinha a partir de URL de imagem/GIF/vídeo |

### Texto

| Comando | O que faz |
|---|---|
| `!ttp texto` | Figurinha estática com texto |
| `!stext texto` | Texto com fundo transparente |
| `!brat texto` | Estilo brat (fundo branco, texto preto) |
| `!attp texto` | Texto animado com gradiente |

### Conversão

| Comando | O que faz |
|---|---|
| `!toimg` | Figurinha → imagem (ou GIF, se animada) |
| `!togif` | Figurinha animada → GIF (MP4 com `gifPlayback`) |
| `!tovideo` | Figurinha animada → MP4 |

### Ajustes e utilidades

| Comando | O que faz |
|---|---|
| `!setpack Nome` | Define o pacote padrão |
| `!setauthor Nome` | Define o autor padrão |
| `!settings` | Mostra as configurações |
| `!autosticker on/off` | Converte automaticamente toda mídia recebida |
| `!help [comando]` | Lista/detalha os comandos |
| `!ping` | Testa a resposta |
| `!status` | Conexão, memória, fila e uptime |
| `!id` | Mostra JIDs do chat (debug) |
| `!del` | Apaga a mensagem citada, quando permitido |

---

## Limites do WhatsApp

- 512×512 px
- Figurinha estática: ~100 KB
- Figurinha animada: ~500 KB e até ~8 segundos
- O bot comprime automaticamente para caber nesses limites

Se a figurinha ficar acima do limite mesmo após as tentativas, o arquivo menor gerado é enviado.

---

## Configuração (`.env`)

| Variável | Padrão | Descrição |
|---|---|---|
| `DASHBOARD_PORT` | `3210` | Porta do painel no host |
| `DASHBOARD_TOKEN` | vazio | Token opcional para proteger o painel |
| `PREFIX` | `!` | Prefixo dos comandos |
| `BOT_NAME` | `Figurinhas` | Nome exibido no painel |
| `DEFAULT_PACK` | `Figurinhas` | Pacote padrão |
| `DEFAULT_AUTHOR` | `Bot pessoal` | Autor padrão |
| `PAIRING_NUMBER` | vazio | Número para pareamento automático |
| `ALLOW_ALL_CHATS` | `false` | Responder em qualquer conversa (só suas mensagens) |
| `AUTO_STICKER` | `false` | Auto-figurinha ligada por padrão |
| `MAX_MEDIA_MB` | `32` | Tamanho máximo de mídia baixada |
| `STATIC_LIMIT_KB` | `100` | Limite da figurinha estática |
| `ANIMATED_LIMIT_KB` | `500` | Limite da figurinha animada |
| `STICKER_SIZE` | `512` | Lado da figurinha |
| `LOG_LEVEL` | `info` | Nível dos logs |
| `BAILEYS_LOG_LEVEL` | `warn` | Nível dos logs do Baileys |
| `TZ` | `America/Sao_Paulo` | Fuso horário |

---

## Dados e backup

```
data/
├── auth/            # sessão do WhatsApp (NÃO compartilhe)
├── auth-backups/    # backups automáticos quando a sessão é desconectada
├── cache/           # cache de emojis
├── tmp/             # arquivos temporários de conversão
└── settings.json    # pacote, autor, auto-figurinha
```

Backup:

```bash
./scripts/backup.sh
```

O arquivo gerado contém a sessão autenticada. Guarde com cuidado.

---

## Manutenção

```bash
# logs
docker compose logs -f

# reiniciar
docker compose restart

# atualizar código/imagem
./scripts/update.sh
```

### Se o WhatsApp desconectar o dispositivo

O bot detecta `loggedOut`, move a sessão antiga para `data/auth-backups/` e reinicia. Basta abrir o painel e escanear o QR de novo.

### QR não aparece

- Confirme que o container está de pé: `docker compose ps`
- Veja os logs: `docker compose logs -f`
- Verifique a porta: `ss -ltnp | grep 3210`
- Se o painel estiver protegido, use `?token=SEU_TOKEN`

---

## O que não está incluído

Para manter o bot leve e sem dependências pagas, ficaram de fora:

- remoção de fundo (precisa de modelo/API)
- geração de imagem por IA (precisa de chave de API)
- downloads de YouTube/Instagram/TikTok
- busca de pacotes no Sticker.ly
- administração de grupos

Esses recursos podem ser adicionados depois, mas cada um traz dependência externa e mais risco de bloqueio.

---

## Estrutura do projeto

```
sticker-bot/
├── src/
│   ├── index.js          # entrada
│   ├── bot.js            # conexão Baileys, reconexão e pareamento
│   ├── handler.js        # roteamento das mensagens
│   ├── http.js           # painel/QR/API
│   ├── commands/         # comandos
│   └── lib/              # conversão, texto, emoji, metadados
├── scripts/
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

---

Feito para uso pessoal. Use com bom senso e por sua conta e risco.
