# BotZap

Site web para receber um vídeo, validar tamanho/duração e gerar um MP4 otimizado para compartilhar no WhatsApp.

## Regras
- Vídeo de entrada: até 50 MB.
- Duração máxima: 30 segundos.
- O áudio original é mantido quando existe faixa de áudio.
- O resultado é um vídeo MP4, não uma figurinha animada nativa com som: o WhatsApp não oferece suporte a áudio dentro de figurinhas.

## Estrutura esperada
```text
botzap/
├── public/
│   └── index.html
├── server.js
└── package.json
```

## Executar
Requisitos: Node.js 18 ou superior e FFmpeg/FFprobe instalados no servidor.

```bash
npm install
npm start
```

Abra `http://localhost:3000`.

## Observações para publicar
O servidor de hospedagem precisa permitir Node.js e executar FFmpeg/FFprobe. Configure HTTPS e limites de uso antes de divulgar o site. Os arquivos gerados são apagados automaticamente após 24 horas.
