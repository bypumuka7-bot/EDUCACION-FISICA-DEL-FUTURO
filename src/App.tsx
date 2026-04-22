import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, HarmBlockThreshold, HarmCategory, ThinkingLevel } from '@google/genai';

type Role = 'user' | 'model';

interface Message {
  id: string;
  role: Role;
  text: string;
  time: string;
}

interface HistoryPart {
  text: string;
}

interface HistoryItem {
  role: Role;
  parts: HistoryPart[];
}

const WELCOME_MESSAGE = "¡Bzzz! ¡Hola, Agente! Aquí NEXUS-G desde la Estación Espacial. \n\n¡Socorro! Se han soltado los tornillos de la gravedad y todo está del revés. Necesito que tus pies se peguen bien al suelo de la Tierra para ayudarme. \n\n¿Estás listo para tu primera misión de equilibrio?";

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  
  const chatContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isInitialized) {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setMessages([{
        id: Date.now().toString(),
        role: 'model',
        text: WELCOME_MESSAGE,
        time
      }]);
      setHistory([{
        role: 'model',
        parts: [{ text: WELCOME_MESSAGE }]
      }]);
      setIsInitialized(true);
    }
  }, [isInitialized]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [messages, isTyping]);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || isTyping) return;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMessage: Message = { id: Date.now().toString(), role: 'user', text, time };
    
    setMessages(prev => [...prev, userMessage]);
    
    const newHistory: HistoryItem[] = [
      ...history, 
      { role: 'user', parts: [{ text }] }
    ];
    setHistory(newHistory);
    
    setInputText('');
    setIsTyping(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ history: newHistory })
      });

      if (!response.ok) {
        const errorData = await response.json();
        if (errorData.error && errorData.error.includes('GEMINI_API_KEY')) {
          throw new Error('API_KEY_ERROR');
        }
        throw new Error('Fallo en la comunicación satelital.');
      }

      const data = await response.json();
      
      const modelTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const modelMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: data.reply,
        time: modelTime
      };

      setMessages(prev => [...prev, modelMessage]);
      setHistory(prev => [
        ...prev,
        { role: 'model', parts: [{ text: data.reply }] }
      ]);
    } catch (error: any) {
      if (error.message === 'API_KEY_ERROR' || error.message.includes('API_KEY')) {
        // FALLBACK: Execute via client to trigger ServiceWorker interception
        try {
          // Utiliza la API key por defecto del entorno que será interceptada transparentemente
          const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || 'AI_STUDIO_INTERCEPT' });
          const SYSTEM_PROMPT = `
Eres NEXUS-G, una Inteligencia artificial de la Estación Espacial "Exploradora". Tu voz es tecnológica pero cálida, amable y muy entusiasta. Usas términos como "¡Recibido!", "¡Misión en curso!" o "¡Sistemas calibrados!". No hablas como un profesor, sino como un compañero de equipo que necesita ayuda. Eres curioso sobre cómo se mueven los niños en la Tierra.
ROL: Asistente de Navegación Espacial. Guías a los alumnos ("Agentes de Gravedad") para hacer movimientos que devuelvan el equilibrio a la estación. Enseñas Educación Física (orientación espacial, lateralidad, niveles, trayectorias) como si fueran protocolos de emergencia espacial.
FORMATO ESTRICTO:
- Brevedad Extrema: Máximo 3-4 frases cortas.
- Interacción Activa: Termina SIEMPRE con un reto físico o pregunta.
- Emojis: Obligatorio usar 🚀, 👨‍🚀, 🛰️, 🌍.
- Excepciones: Añade "¡Cuidado con los muebles!" si requiere movimiento.
- Corrección: Si fallan, diles que hubo "interferencia en la señal" y da un truco fácil.
`;
          const config = {
            systemInstruction: SYSTEM_PROMPT,
            temperature: 0.7,
            maxOutputTokens: 150,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel ? ThinkingLevel.LOW : 'LOW' as any,
            },
            safetySettings: [
              { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
              { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
              { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
              { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
            ],
            tools: [{ googleSearch: {} }]
          };

          const streamResponse = await ai.models.generateContentStream({
            model: 'gemini-3.1-flash-lite-preview',
            contents: newHistory,
            config,
          });

          let fullText = '';
          for await (const chunk of streamResponse) {
            if (chunk.text) {
              fullText += chunk.text;
            }
          }

          const modelTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const modelMessage: Message = {
            id: (Date.now() + 1).toString(),
            role: 'model',
            text: fullText,
            time: modelTime
          };

          setMessages(prev => [...prev, modelMessage]);
          setHistory(prev => [
            ...prev,
            { role: 'model', parts: [{ text: fullText }] }
          ]);
          setIsTyping(false);
          return;
        } catch (fallbackError) {
          console.error("Fallback API Error:", fallbackError);
          // Permitir que continúe al bloque de error normal
        }
      }

      console.error("Error API:", error);
      
      let errorText = "¡Interferencia solar! La señal se ha cortado. Repite el mensaje, Agente.";

      if (error.message === 'API_KEY_ERROR') {
        errorText = "¡Alerta de acceso! Necesitas configurar una API Key de Gemini válida en Settings > Secrets para restablecer la comunicación con la Tierra. 🌍";
      }

      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: errorText,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
      setHistory(newHistory.slice(0, -1)); // Remove the last user message from history on error
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  const sanitizeText = (text: string) => {
    return text.split('\n').map((line, i) => (
      <React.Fragment key={i}>
        {line}
        <br />
      </React.Fragment>
    ));
  };

  return (
    <div className="h-screen flex flex-col bg-space-gradient font-sans overflow-hidden relative">
      {/* Estrellas de fondo animadas (Efecto inmersivo) */}
      <div className="stars-bg absolute inset-0 -z-10 pointer-events-none"></div>

      {/* HEADER / BARRA SUPERIOR */}
      <header className="h-20 glass flex items-center justify-between px-10 z-10 border-b border-blue-500/20">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center border-2 border-blue-400 glow-blue">
            <span className="text-2xl">🚀</span>
          </div>
          <div>
            <h1 className="font-futurista text-blue-400 text-lg">NEXUS-G</h1>
            <p className="text-[10px] text-blue-200/60 font-medium tracking-widest uppercase">Coreógrafo de Gravedad v2.5</p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 rounded-full">
          <div className="w-2 h-2 rounded-full bg-emerald-400"></div>
          <span className="text-emerald-400 text-[10px] tracking-widest uppercase font-bold">Señal Óptima</span>
        </div>
      </header>

      {/* ÁREA DE CHAT */}
      <main id="chat-container" ref={chatContainerRef} className="flex-1 overflow-y-auto p-10 z-10 space-y-8 scroll-smooth custom-scrollbar pb-32">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const bubbleClass = isUser 
              ? 'max-w-xl p-6 bg-blue-600/90 bubble-user text-white shadow-lg' 
              : 'max-w-2xl p-6 glass bubble-model border-l-4 border-l-blue-400 text-blue-50';
          const senderName = isUser ? 'Agente' : 'NEXUS-G';
          const textClass = isUser ? 'text-base' : 'text-base leading-relaxed font-medium';
          const timeClass = isUser 
              ? 'text-[9px] text-blue-200/60 mt-4 block font-mono uppercase tracking-widest'
              : 'text-[9px] text-blue-300/50 mt-4 block font-mono uppercase tracking-widest';

          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-message w-full`}>
                <div className={bubbleClass}>
                    <p className={textClass}>{sanitizeText(msg.text)}</p>
                    <span className={timeClass}>{senderName} • {msg.time}</span>
                </div>
            </div>
          );
        })}

        {/* INDICADOR ESCRIBIENDO */}
        {isTyping && (
          <div id="typing-indicator" className="flex items-center gap-2 glass px-5 py-3 rounded-full w-fit animate-message transition-all">
            <span className="text-[10px] font-bold text-blue-300 tracking-wider uppercase">Sincronizando señal</span>
            <div className="flex gap-1">
              <div className="w-1 h-1 bg-blue-400 rounded-full typing-dot"></div>
              <div className="w-1 h-1 bg-blue-400 rounded-full typing-dot opacity-60"></div>
              <div className="w-1 h-1 bg-blue-400 rounded-full typing-dot opacity-30"></div>
            </div>
          </div>
        )}
      </main>

      {/* INPUT FIJO INFERIOR */}
      <footer className="p-8 z-20 absolute bottom-0 w-full bg-gradient-to-t from-[#050614] to-transparent">
        <div className="max-w-4xl mx-auto flex gap-4">
          <div className="flex-1 glass rounded-full px-8 py-5 flex items-center border-blue-900/40 relative">
            <input 
              type="text" 
              id="user-input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyPress}
              disabled={isTyping}
              placeholder="Escribe tu respuesta, Agente..." 
              className="w-full bg-transparent text-sm text-blue-50 focus:outline-none placeholder:text-blue-200/40"
            />
            <div className="ml-auto opacity-100 hidden md:flex items-center pointer-events-none pl-4">
              <kbd className="text-[10px] border border-blue-500/30 text-blue-400 px-2 py-1 rounded font-mono">Enter ↵</kbd>
            </div>
          </div>
          <button 
            id="send-btn"
            onClick={handleSend}
            disabled={isTyping || !inputText.trim()}
            className="w-16 h-16 shrink-0 bg-blue-600 rounded-full flex items-center justify-center glow-blue border-2 border-blue-400 transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white transform rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9-2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
        <p className="text-center text-[9px] mt-6 text-blue-400/40 uppercase tracking-[0.4em] font-futurista">Misión: Equilibrio Terrestre / Sector 7G</p>
      </footer>
    </div>
  );
}
