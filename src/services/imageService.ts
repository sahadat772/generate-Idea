import { GoogleGenAI } from "@google/genai";

let aiInstance: GoogleGenAI | null = null;

const getAI = () => {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in your environment settings.");
    }
    aiInstance = new GoogleGenAI({ apiKey });
  }
  return aiInstance;
};

export interface GenerateImageOptions {
  prompt: string;
  aspectRatio?: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
}

export const generateImage = async (options: GenerateImageOptions): Promise<string> => {
  const ai = getAI();
  const { prompt, aspectRatio = "1:1" } = options;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            text: prompt,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio,
        },
      },
    });

    if (!response.candidates?.[0]?.content?.parts) {
      throw new Error("No image generated in the response");
    }

    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData) {
        const base64Data = part.inlineData.data;
        return `data:${part.inlineData.mimeType || 'image/png'};base64,${base64Data}`;
      }
    }

    throw new Error("No image data found in the response parts");
  } catch (error) {
    console.error("Image generation failed:", error);
    throw error;
  }
};

export const generateComponentMockup = async (componentName: string, documentation: string): Promise<string> => {
  const prompt = `A high-fidelity 3D architectural mockup for a software component named "${componentName}". 
  Technical details: ${documentation}. 
  Style: Minimalist, tech-forward, blueprint aesthetic with glowing indigo data paths, professional dark theme, isometric view, photorealistic 8k render.`;
  
  return generateImage({ prompt, aspectRatio: "16:9" });
};
