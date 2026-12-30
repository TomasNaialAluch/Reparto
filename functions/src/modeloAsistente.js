// Gemini para el asistente, por Vertex AI con la identidad del proyecto (igual que llm.js): no hay clave.
// Adapta @google/genai a la forma que usa agente.js (startChat / sendMessage / functionCalls / text).
import { GoogleGenAI } from '@google/genai';

const adaptar = (r) => ({
  response: {
    functionCalls: () => r.functionCalls || [],
    text: () => r.text || '',
  },
});

/** Pasa un audio a texto. Devuelve la respuesta cruda: { hay_voz, texto } en JSON. El audio viaja en el pedido, no se sube a ningún lado. */
export const crearTranscriptorVertex = ({ proyecto = process.env.GCLOUD_PROJECT, modelo, alUsar = () => {} }) => {
  const ia = new GoogleGenAI({ vertexai: true, project: proyecto, location: 'global' });
  return async ({ instrucciones, mime, data }) => {
    const r = await ia.models.generateContent({
      model: modelo,
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data } }, { text: 'Pasá esta nota a texto.' }] }],
      config: {
        systemInstruction: instrucciones, temperature: 0, maxOutputTokens: 4000, responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { hay_voz: { type: 'BOOLEAN' }, texto: { type: 'STRING' } }, required: ['hay_voz', 'texto'] },
      },
    });
    alUsar(r.usageMetadata);
    return r.text || '';
  };
};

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
