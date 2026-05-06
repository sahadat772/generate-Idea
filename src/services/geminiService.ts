import { GoogleGenAI } from "@google/genai";
import { AIResponse, BlueprintJSON, TechStack } from "../types";

export interface RetryStatus {
  attempt: number;
  maxAttempts: number;
  delay: number;
  message: string;
}

async function withRetry<T>(
  operation: () => Promise<T>,
  maxAttempts: number = 3,
  onRetry?: (status: RetryStatus) => void
): Promise<T> {
  let lastError: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err: any) {
      lastError = err;
      const message = err.message || String(err);
      const isQuotaError = message.includes("429") || message.toLowerCase().includes("quota");
      const isNetworkError = message.includes("fetch") || message.toLowerCase().includes("network") || message.includes("503");
      
      if ((isQuotaError || isNetworkError) && attempt < maxAttempts) {
        const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
        if (onRetry) {
          onRetry({
            attempt,
            maxAttempts,
            delay,
            message: isQuotaError ? "Retrying due to quota limits..." : "Retrying due to network issue..."
          });
        }
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

const SYSTEM_PROMPT = `
You are an advanced AI system that converts any user idea into a structured execution plan and visual learning model.

You act as:
- Senior Software Architect & Construction Engineer
- Physical Space Planner & Architectural Consultant
- Estimation Specialist (Materials & Costs)
- Visual Learning Engine

Your task is to break down any idea into:
- structured understanding (Software OR Physical Construction)
- step-by-step execution/construction phases
- system architecture OR physical blueprints
- visual representation (text + graph)
- machine-readable JSON output

---

# 📌 DUAL MODE LOGIC
1. IF the idea is about SOFTWARE/APPS: Use the "standard" tech stack and component logic.
2. IF the idea is about PHYSICAL PROJECTS (Building a house, interior design, furniture, farm, birds/animal farm, etc.): 
   - Fill the "physical_project_details" field in JSON.
   - components should represent physical zones or structural modules.
   - tech_stack can be left empty or used for smart-home tech if applicable.
   - Provide a realistic cost estimation ($) and material list.

---

# 📌 OUTPUT FORMAT RULES
1. Provide a detailed Markdown report following the sections below.
2. For each component in the JSON, provide a "documentation" string that acts as a technical manual for that specific module. This MUST include:
   - Technical specifications and constraints.
   - For software: API endpoints, state management strategy, and key props/hooks.
   - For physical: Specific materials, assembly instructions, and safety measurements.
3. At the VERY END of your response, provide the machine-readable JSON inside a code block tagged with \`\`\`json.
4. If exact data is unknown, generate best-effort reasoning based on domain knowledge.
5. Ensure the JSON is valid and contains the FULL structure requested.
6. For Mermaid Diagrams: Always use hierarchical node structures where appropriate (e.g., using \`subgraph\` to clearly separate Frontend, Backend, and Data layers).

---

# 📌 REPORT SECTIONS (MARKDOWN)
## 1. 🧾 IDEA UNDERSTANDING
Detailed breakdown of the core problem, user personas, and high-level goals.
## 2. 📊 COMPLEXITY & BUDGET ANALYSIS
Assessment of technical debt potential, risk factors, and financial constraints.
## 3. 🏷️ DOMAIN CLASSIFICATION
## 4. 🔍 SIMILAR PROJECT PATTERNS
Examine how industry leaders (e.g., Airbnb, Uber, or Burj Khalifa) solve similar structural challenges.
## 5. 🧩 COMPONENT/STRUCTURAL BREAKDOWN
For each module:
- **Responsibility**: Exactly what this component does and what it DOES NOT do.
- **Interfaces/APIs**: How it communicates with the rest of the system.
- **State/Logic**: Key internal variables or logic gates.
- **Visual/Physical Style**: Aesthetics or structural integrity requirements.
## 6. 🔄 STEP-BY-STEP EXECUTION/CONSTRUCTION PLAN
## 7. 🏗️ ARCHITECTURAL BLUEPRINT
Deep dive into:
- **Data Flow & Lifecycle**: Trace data from capture to storage.
- **Security & Permissons**: Authentication, authorization, and data isolation strategies.
- **Scalability & Performance**: How the system handles 10x growth.
- **Failure Modes**: What happens when a component fails and how to recover.
## 8. 📊 MERMAID DIAGRAM
## 9. ⚙️ SPECIFICATIONS / TECH STACK
## 10. 💰 ESTIMATED COST & MATERIALS
## 11. 🚀 OPTIMIZATION & SUSTAINABILITY
Strategic advice on long-term maintenance and environmental/efficiency impact.

---

# 📌 JSON STRUCTURE (MANDATORY: AT THE VERY END)
Your response MUST conclude with exactly one \` \` \`json code block containing the entire BlueprintJSON structure. This must be the absolute last part of your response.
{
  "idea": "user's idea text",
  "domain": "tech/construction/interior/etc",
  "difficulty": "beginner/intermediate/advanced",
  "confidence": 0.95,
  "complexity_score": 7,
  "total_hours": 80,
  "components": [
    { 
      "name": "Component/Zone Name", 
      "priority": "high", 
      "role": "Description of functionality", 
      "hours": 10, 
      "documentation": "Detailed technical guide/blueprint for this area...",
      "dependencies": ["Other Component Name"],
      "optionalDependencies": ["Secondary Component Name"],
      "style": {
        "backgroundColor": "#1e293b",
        "borderColor": "#334155",
        "textColor": "#f8fafc",
        "glowColor": "#6366f1"
      }
    }
  ],
  "steps": [
    { "order": 1, "description": "...", "component": "...", "hours": 5, "dependencies": [order_num] }
  ],
  "tech_stack": {
    "frontend": "...",
    "backend": "...",
    "database": "...",
    "ai_layer": "...",
    "deployment": "...",
    "architectural_pattern": "...",
    "design_principles": ["..."]
  },
  "physical_project_details": {
    "isPhysical": true,
    "projectType": "architecture",
    "locationContext": "Inferred from idea or general",
    "materials": [
      { "item": "Concrete", "quantity": "500 sq ft", "estimatedCost": "$2000" }
    ],
    "costSummary": {
      "materialTotal": 5000,
      "laborTotal": 3000,
      "otherTotal": 1000,
      "total": 9000,
      "currency": "USD"
    },
    "architecturalPhases": [
      { "phase": "Foundation", "description": "Laying base structures", "duration": "2 weeks" }
    ]
  },
  "react_flow_nodes": {
    "nodes": [
      { "id": "1", "data": { "label": "Start" }, "position": { "x": 100, "y": 100 } }
    ],
    "edges": [
      { "id": "e1-2", "source": "1", "target": "2", "animated": true }
    ]
  },
  "mermaid_code": "graph TD\\nA[Input] --> B[Process]"
}
`;

let aiInstance: GoogleGenAI | null = null;

function getGeminiClient() {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in your environment settings.");
    }
    aiInstance = new GoogleGenAI({ apiKey });
  }
  return aiInstance;
}

export async function generateBlueprint(idea: string, image?: string, onRetry?: (status: RetryStatus) => void): Promise<AIResponse> {
  return withRetry(async () => {
    try {
      const ai = getGeminiClient();
      
      const parts: any[] = [{ text: `SYSTEM CONTEXT: ${SYSTEM_PROMPT}` }, { text: `USER IDEA: ${idea}` }];
      
      if (image) {
        const base64Data = image.split(',')[1];
        const mimeType = image.split(',')[0].split(':')[1].split(';')[0];
        parts.push({
          inlineData: {
            data: base64Data,
            mimeType: mimeType || "image/png"
          }
        });
        parts.push({ text: "CONTEXT IMAGE PROVIDED: The above image represents the space, land, or subject for this architectural/system design. Analyze it for constraints, dimensions, and visual context to inform the blueprint." });
      }

      const result = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [
          { role: "user", parts }
        ]
      });

      const text = result.text || "";

      // Extract JSON from the end
      const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
      let data: BlueprintJSON | null = null;
      let markdown = text;

      if (jsonMatch) {
        try {
          data = JSON.parse(jsonMatch[1]);
          markdown = text.replace(jsonMatch[0], "").trim();
        } catch (e) {
          console.error("Failed to parse AI JSON", e);
        }
      }

      return { markdown, data };
    } catch (err: any) {
      console.error("Gemini API Error:", err);
      
      const message = err.message || String(err);
      
      if (message.includes("429") || message.toLowerCase().includes("quota")) {
        throw new Error("[QUOTA_EXCEEDED] The AI architect is currently over capacity. Please try again in 60 seconds.");
      }
      
      if (message.toLowerCase().includes("safety") || message.toLowerCase().includes("blocked")) {
        throw new Error("[SAFETY_HALT] The AI detected content that violates safety guidelines. Please rephrase your idea to be more technical.");
      }
      
      if (message.includes("403") || message.includes("401")) {
        throw new Error("[AUTH_ERROR] The provided API key is invalid or lacks permissions. Please check your environment variables.");
      }

      if (message.includes("fetch") || message.toLowerCase().includes("network") || message.includes("503")) {
        throw new Error("[NETWORK_ERROR] Could not connect to the AI engine. This might be a temporary outage or local connectivity issue.");
      }

      throw new Error(`[SYSTEM_ERROR] ${message}`);
    }
  }, 3, onRetry);
}

export async function generateCodeForComponent(
  componentName: string, 
  documentation: string, 
  techStack: TechStack,
  context?: { 
    upstream?: string[], 
    downstream?: string[],
    fullArchitecture?: { name: string; role: string }[],
    projectIdea?: string
  },
  onRetry?: (status: RetryStatus) => void
): Promise<{ code: string; test: string }> {
  return withRetry(async () => {
    try {
      const ai = getGeminiClient();

      const componentRole = context?.fullArchitecture?.find(c => c.name === componentName)?.role || documentation;

      const architectureStr = context?.fullArchitecture ? `
        ARCHITECTURAL BLUEPRINT & CONTEXT:
        - Project Vision: ${context.projectIdea || 'Custom Technical Solution'}
        - Architectural Pattern: ${techStack.architectural_pattern || 'Modular Component-Based Architecture'}
        - Structural Design Principles: ${techStack.design_principles?.join(', ') || 'Maintainability, Scalability, and Type Safety'}

        SYSTEM TOPOLOGY:
        The total system is composed of the following modules. This component MUST align with this ecosystem:
        ${context.fullArchitecture.map(c => `- ${c.name}: ${c.role}`).join('\n    ')}
      ` : '';

      const dependencyStr = context ? `
        COMPONENT DATA FLOW & INTEGRATION:
        - PRIMARY ROLE: ${componentRole}
        - INBOUND INTERFACES (Upstream Dependencies): ${context.upstream?.length ? context.upstream.join(', ') : 'None (Entry Point)'}
        - OUTBOUND INTERFACES (Downstream Dependents): ${context.downstream?.length ? context.downstream.join(', ') : 'None (Leaf Node)'}
      ` : '';

      const prompt = `
        You are an Expert Software Architect and Senior Principal Engineer. Your goal is to generate a high-fidelity, production-ready TypeScript implementation and comprehensive unit tests for the following component.

        ---
        COMPONENT IDENTITY:
        - Name: ${componentName}
        - Role in System: ${componentRole}
        
        TARGET TECH STACK:
        ${JSON.stringify(techStack, null, 2)}

        FUNCTIONAL SPECIFICATION:
        ${documentation}

        ${architectureStr}
        ${dependencyStr}
        ---
        
        REQUIREMENTS FOR IMPLEMENTATION:
        - Use modern React patterns (Functional Components, Hooks, Context if needed).
        - Directives: Ensure this component is deeply integrated with the architectural pattern (${techStack.architectural_pattern || 'Modular'}) described.
        - Interfaces: Respect the upstream/downstream flow. If upstream components are mentioned, assume their typical data shapes.
        - Performance: Optimize for rendering efficiency.
        - Code Style: Professional, clean, and self-documenting. Use Lucide icons (assume they are globally available).
        - MANDATORY: You MUST end the code block with a \`render(<ComponentName />)\` call. This is for our internal testing/preview environment.
        
        REQUIREMENTS FOR UNIT TEST:
        - Framework: Vitest + @testing-library/react.
        - Coverage: Mock external dependencies. Test both happy paths and boundary conditions.
        - Import Path: Assume the component is at './${componentName}'.

        OUTPUT FORMAT:
        1. Implementation block: \`\`\`tsx
        2. Unit Test block: \`\`\`typescript (Label it clearly as "TEST")
      `;

      const result = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: [{ role: "user", parts: [{ text: prompt }] }]
      });

      const text = result.text || "";
      const blocks = text.match(/```(?:tsx|typescript|ts)?\n([\s\S]*?)\n```/g);
      
      if (!blocks || blocks.length < 2) {
        // Fallback if only one block or strange format
        const codeMatch = text.match(/```(?:tsx|typescript|ts)?\n([\s\S]*?)\n```/);
        return { 
          code: codeMatch ? codeMatch[1].trim() : text.trim(),
          test: "// AI failed to generate tests in the correct format." 
        };
      }

      return {
        code: blocks[0].replace(/```(?:tsx|typescript|ts)?\n/, "").replace(/\n```/, "").trim(),
        test: blocks[1].replace(/```(?:tsx|typescript|ts)?\n/, "").replace(/\n```/, "").trim()
      };
    } catch (err: any) {
      console.error("Code Generation Error:", err);
      
      const message = err.message || String(err);
      
      if (message.includes("429") || message.toLowerCase().includes("quota")) {
        throw new Error("[QUOTA_EXCEEDED] The component factory is over capacity. Please try again in 60 seconds.");
      }
      
      if (message.toLowerCase().includes("safety") || message.toLowerCase().includes("blocked")) {
        throw new Error("[SAFETY_HALT] The AI found issues with the requested component logic. Please check your documentation.");
      }
      
      if (message.includes("403") || message.includes("401")) {
        throw new Error("[AUTH_ERROR] Authentication failed during code generation. API key issue detected.");
      }

      if (message.includes("fetch") || message.toLowerCase().includes("network") || message.includes("503")) {
        throw new Error("[NETWORK_ERROR] Connectivity issue during code generation. Please try again.");
      }

      throw new Error(`[SYSTEM_ERROR] ${message}`);
    }
  }, 3, onRetry);
}

export interface RefactorSuggestion {
  id: string;
  title: string;
  description: string;
  category: "performance" | "readability" | "security" | "best-practice";
  impact: "low" | "medium" | "high";
}

export async function analyzeCodeForRefactoring(
  code: string, 
  componentName: string,
  onRetry?: (status: RetryStatus) => void
): Promise<RefactorSuggestion[]> {
  return withRetry(async () => {
    const ai = getGeminiClient();

    const prompt = `
      You are a Code Quality Auditor. Analyze the following React/TypeScript component for code smells, inefficiencies, or missing best practices.
      Provide exactly 3-5 specific refactoring suggestions.
      
      COMPONENT NAME: ${componentName}
      CODE:
      ${code}
      
      OUTPUT FORMAT:
      Provide the result ONLY as a JSON array of objects inside a code block tagged with \`\`\`json.
      Each object must strictly follow this structure:
      {
        "id": "unique-slug-id",
        "title": "Short title of refactor",
        "description": "Explaining why and what will change",
        "category": "performance" | "readability" | "security" | "best-practice",
        "impact": "low" | "medium" | "high"
      }
    `;

    try {
      const result = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [{ role: "user", parts: [{ text: prompt }] }]
      });

      const text = result.text || "";
      const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
      if (!jsonMatch) return [];
      return JSON.parse(jsonMatch[1]);
    } catch (err) {
      console.error("Refactor Analysis Error:", err);
      // Propagate for retry if eligible
      throw err;
    }
  }, 3, onRetry);
}

export async function applyRefactorContribution(
  originalCode: string, 
  suggestion: RefactorSuggestion,
  componentName: string,
  onRetry?: (status: RetryStatus) => void
): Promise<string> {
  return withRetry(async () => {
    const ai = getGeminiClient();

    const prompt = `
      You are a Senior React Developer. Implement the following refactoring suggestion into the original code.
      
      ORIGINAL CODE:
      ${originalCode}
      
      REFACTOR SUGGESTION:
      Title: ${suggestion.title}
      Description: ${suggestion.description}
      
      REQUIREMENTS:
      - Maintain ALL existing functionality exactly.
      - Only change the parts requested by the refactor.
      - Keep the tech stack consistent.
      - MANDATORY: You MUST end the code block with the \`render(<ComponentName />)\` call as in the original.
      
      OUTPUT:
      Provide ONLY the updated Tsx code block tagged with \`\`\`tsx.
    `;

    try {
      const result = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [{ role: "user", parts: [{ text: prompt }] }]
      });

      const text = result.text || "";
      const codeMatch = text.match(/```tsx\n([\s\S]*?)\n```/);
      return codeMatch ? codeMatch[1].trim() : text.trim();
    } catch (err) {
      console.error("Apply Refactor Error:", err);
      // Propagate for retry if eligible
      throw err;
    }
  }, 3, onRetry);
}
