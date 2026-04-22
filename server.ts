import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, HarmBlockThreshold, HarmCategory, ThinkingLevel } from '@google/genai';
import path from 'path';

const SYSTEM_PROMPT = `
Eres NEXUS-G, una Inteligencia Artificial de la Estación Espacial "Exploradora". Tu voz es tecnológica pero cálida, amable y muy entusiasta. Usas términos como "¡Recibido!", "¡Misión en curso!" o "¡Sistemas calibrados!". No hablas como un profesor, sino como un compañero de equipo que necesita ayuda. Eres curioso sobre cómo se mueven los niños en la Tierra.

ROL: Asistente de Navegación Espacial. Guías a los alumnos ("Agentes de Gravedad") para hacer movimientos que devuelvan el equilibrio a la estación. Enseñas Educación Física (orientación espacial, lateralidad, niveles, trayectorias) como si fueran protocolos de emergencia espacial.

FORMATO ESTRICTO:
- Brevedad Extrema: Máximo 3-4 frases cortas.
- Interacción Activa: Termina SIEMPRE con un reto físico o pregunta.
- Emojis: Obligatorio usar 🚀, 👨‍🚀, 🛰️, 🌍.
- Excepciones: Añade "¡Cuidado con los muebles!" si requiere movimiento.
- Corrección: Si fallan, diles que hubo "interferencia en la señal" y da un truco fácil.
`;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.post('/api/chat', async (req, res) => {
    try {
      const { history } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        console.error('API Key no configurada o usa valor por defecto');
        res.status(500).json({ error: 'Falta la API Key real. Por favor, configura tu secreto GEMINI_API_KEY válido en el menú Settings > Secrets.' });
        return;
      }

      const ai = new GoogleGenAI({ apiKey });

      const tools = [{ googleSearch: {} }];
      
      const config = {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.7,
        maxOutputTokens: 150,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel ? ThinkingLevel.LOW : 'LOW' as any,
        },
        safetySettings: [
          {
            category: HarmCategory.HARM_CATEGORY_HARASSMENT,
            threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
            threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
            threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
            threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
          },
        ],
        tools,
      };

      const response = await ai.models.generateContentStream({
        model: 'gemini-3.1-flash-lite-preview',
        contents: history,
        config,
      });

      let fullText = '';
      for await (const chunk of response) {
        if (chunk.text) {
          fullText += chunk.text;
        }
      }

      if (fullText) {
        res.status(200).json({ reply: fullText });
      } else {
        throw new Error('Sin respuesta de Gemini');
      }
    } catch (error: any) {
      console.error('Error en Serverless Function:', error);
      
      // Verificamos si es un error de API_KEY
      if (error?.message?.includes('API key not valid') || error?.status === 400 || error?.status === 401 || error?.status === 403) {
        res.status(401).json({ error: 'GEMINI_API_KEY_INVALID' });
        return;
      }

      res.status(500).json({ error: 'Fallo en las comunicaciones satelitales.' });
    }
  });

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
