export enum UserRole {
  VIEWER = 'viewer',
  EDITOR = 'editor',
  ADMIN = 'admin'
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
}

export interface BlueprintComponent {
  name: string;
  priority: 'high' | 'med' | 'low';
  role: string;
  hours: number;
  documentation?: string;
  isReusableInstance?: boolean;
  dependencies?: string[]; // Names of other components this depends on
  optionalDependencies?: string[]; // Names of other components this optionally depends on
  style?: {
    backgroundColor?: string;
    borderColor?: string;
    textColor?: string;
    glowColor?: string;
    padding?: string;
    borderRadius?: string;
    fontFamily?: string;
    fontSize?: string;
    gap?: string;
  };
}

export interface BlueprintStep {
  order: number;
  description: string;
  component: string;
  hours: number;
  dependencies?: number[]; // Orders of other steps this depends on
}

export interface TechStack {
  frontend?: string;
  backend?: string;
  database?: string;
  ai_layer?: string;
  deployment?: string;
  mobile?: string;
  cloud?: string;
  architectural_pattern?: string;
  design_principles?: string[];
}

export interface ReactFlowNode {
  id: string;
  data: { label: string };
  position: { x: number; y: number };
  type?: string;
}

export interface ReactFlowEdge {
  id: string;
  source: string;
  target: string;
  animated?: boolean;
}

export interface MaterialItem {
  item: string;
  quantity: string;
  estimatedCost: string;
}

export interface PhysicalProjectDetails {
  isPhysical: boolean;
  projectType: 'architecture' | 'construction' | 'interior' | 'furniture' | 'other';
  locationContext?: string;
  materials: MaterialItem[];
  costSummary: {
    materialTotal: number;
    laborTotal: number;
    otherTotal: number;
    total: number;
    currency: string;
  };
  architecturalPhases: {
    phase: string;
    description: string;
    duration: string;
  }[];
}

export interface BlueprintJSON {
  idea: string;
  domain: string;
  difficulty: string;
  confidence: number;
  complexity_score: number;
  total_hours: number;
  components: BlueprintComponent[];
  steps: BlueprintStep[];
  tech_stack: TechStack;
  context_image?: string;
  physical_project_details?: PhysicalProjectDetails;
  react_flow_nodes: {
    nodes: ReactFlowNode[];
    edges: ReactFlowEdge[];
  };
  mermaid_code: string;
}

export interface AIResponse {
  markdown: string;
  data: BlueprintJSON | null;
}
