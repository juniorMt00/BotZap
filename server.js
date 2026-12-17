const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { randomUUID } = require("crypto");
const { spawn } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const UPLOAD_DIR = path.join(ROOT, "uploads");
const OUTPUT_DIR = path.join(ROOT, "outputs");
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";

for (const dir of [UPLOAD_DIR, OUTPUT_DIR]) fs.mkdirSync(dir, { recursive: true });
app.use(express.static(path.join(ROOT, "public")));
app.use("/outputs", express.static(OUTPUT_DIR, { fallthrough: false }));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".mp4";
    cb(null, `${randomUUID()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("video/")) return cb(new Error("Envie um arquivo de vídeo."));
    cb(null, true);
  }
});

function runFFmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args);
    let stderr = "";
    child.stderr.on("data", chunk => stderr += chunk.toString());
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve() : reject(new Error(stderr.slice(-2500) || `FFmpeg terminou com código ${code}`)));
  });
}

function probeDuration(file) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file]);
    let out = "", err = "";
    child.stdout.on("data", d => out += d.toString());
    child.stderr.on("data", d => err += d.toString());
    child.on("error", reject);
    child.on("close", code => {
      if (code !== 0) return reject(new Error(err || "Não foi possível ler a duração do vídeo."));
      const duration = Number.parseFloat(out.trim());
      if (!Number.isFinite(duration)) return reject(new Error("Duração do vídeo inválida."));
      resolve(duration);
    });
  });
}

app.post("/api/create", (req, res) => {
  upload.single("video")(req, res, async err => {
    if (err) {
      const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({ error: err.message || "Não foi possível enviar o vídeo." });
    }
    if (!req.file) return res.status(400).json({ error: "Selecione um vídeo." });

    const input = req.file.path;
    const id = path.parse(req.file.filename).name;
    const output = path.join(OUTPUT_DIR, `${id}-botzap.mp4`);

    try {
      const duration = await probeDuration(input);
      if (duration > 30.05) {
        fs.unlink(input, () => {});
        return res.status(400).json({ error: `O vídeo tem ${duration.toFixed(1)} segundos. O limite é 30 segundos.` });
      }

      // MP4 otimizado para compartilhamento; preserva o áudio original quando presente.
      await runFFmpeg([
        "-y", "-i", input,
        "-t", "30",
        "-map", "0:v:0", "-map", "0:a?",
        "-vf", "scale='min(720,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart", "-shortest", output
      ]);

      fs.unlink(input, () => {});
      return res.json({
        success: true,
        message: "Vídeo processado. Ele mantém o áudio e está pronto para compartilhar no WhatsApp como vídeo.",
        videoUrl: `/outputs/${path.basename(output)}`,
        duration: Math.min(duration, 30),
        format: "video/mp4",
        whatsappNote: "O WhatsApp não permite áudio incorporado em uma figurinha animada nativa. Este arquivo é um vídeo com áudio; uma figurinha animada sem som pode ser gerada separadamente."
      });
    } catch (e) {
      fs.unlink(input, () => {});
      fs.unlink(output, () => {});
      console.error(e);
      return res.status(500).json({ error: "Falha ao processar o vídeo. Verifique se FFmpeg e FFprobe estão instalados no servidor." });
    }
  });
});

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "BotZap" }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Erro inesperado no servidor." });
});

app.listen(PORT, () => console.log(`BotZap rodando em http://localhost:${PORT}`));
