// Gemini para el asistente, por Vertex AI con la identidad del proyecto (igual que llm.js): no hay clave.
// Adapta @google/genai a la forma que usa agente.js (startChat / sendMessage / functionCalls / text).
import { GoogleGenAI } from '@google/genai';

const adaptar = (r) => ({
  response: {
    functionCalls: () => r.functionCalls || [],
    text: () => r.text || '',
  },
});

// `alUsar` recibe el `usageMetadata` de cada respuesta, para contar el gasto.
export const crearModeloVertex = ({ proyecto = process.env.GCLOUD_PROJECT, modelo, alUsar = () => {} }) => {
  const ia = new GoogleGenAI({ vertexai: true, project: proyecto, location: 'global' });
  return ({ systemInstruction, functionDeclarations }) => ({
    startChat: ({ history }) => {
      const chat = ia.chats.create({
        model: modelo,
        history,
        config: { systemInstruction, tools: [{ functionDeclarations }] },
      });
      return {
        sendMessage: async (message) => {
          const r = await chat.sendMessage({ message });
          alUsar(r.usageMetadata);
          return adaptar(r);
        },
      };
    },
  });
};
