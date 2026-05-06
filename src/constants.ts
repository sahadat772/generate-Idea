import { ShoppingCart, Share2, LayoutDashboard, Wand2, Activity, Home, Briefcase, Bird, Hammer } from 'lucide-react';

export const TEMPLATES = [
  {
    id: 'ecommerce',
    title: 'E-Commerce Store',
    description: 'High-performance storefront with headless CMS and payment integration.',
    prompt: 'Build a high-performance e-commerce storefront for a luxury fashion brand. Include features like real-time inventory, Stripe payment integration, a headless CMS for content, and SEO optimization.',
    icon: ShoppingCart,
    color: 'indigo'
  },
  {
    id: 'architecture',
    title: 'Modern House',
    description: '2-Story sustainable residential architecture for modern living.',
    prompt: 'Architecture: A modern 2-story sustainable house design with 4 bedrooms, open-plan kitchen, and solar integration for a 2000 sq ft land area.',
    icon: Home,
    color: 'blue'
  },
  {
    id: 'interior',
    title: 'Home Office',
    description: 'Ergonomic and aesthetic minimalist workspace design.',
    prompt: 'Interior Design: A minimalist home office setup in a 10x12 ft room. Focus on ergonomics, natural lighting, and hidden cable management.',
    icon: Briefcase,
    color: 'purple'
  },
  {
    id: 'farm',
    title: 'Poultry Farm',
    description: 'Modern bird farm layout with automated climate control.',
    prompt: 'Construction: Design a modern poultry farm for 1000 birds. Include automated feeding systems, climate control, and waste management layout.',
    icon: Bird,
    color: 'green'
  },
  {
    id: 'furniture',
    title: 'Bamboo Furniture',
    description: 'Sustainable and modular outdoor bamboo furniture set.',
    prompt: 'Furniture Design: Create a sustainable bamboo outdoor furniture set. Must be weather-resistant and modular for different patio sizes.',
    icon: Hammer,
    color: 'pink'
  },
  {
    id: 'saas',
    title: 'SaaS Dashboard',
    description: 'Multi-tenant enterprise dashboard with analytics and RBAC.',
    prompt: 'Design a B2B SaaS dashboard for supply chain management. Include multi-tenant support, role-based access control, interactive data visualizations for logistics, and automated reporting.',
    icon: LayoutDashboard,
    color: 'blue'
  },
  {
    id: 'ai-app',
    title: 'AI Image Engine',
    description: 'Image generation platform using Stable Diffusion or DALL-E.',
    prompt: 'Build an AI-powered image generation tool. Architecture should handle asynchronous job processing, credit-based billing, a public gallery with search, and integration with a diffusion model API.',
    icon: Wand2,
    color: 'pink'
  },
  {
    id: 'fitness',
    title: 'Fitness Tracker',
    description: 'Mobile-first wellness app with wearable data sync.',
    prompt: 'Architect a comprehensive health and fitness app. It should sync with wearable devices, provide personalized workout plans based on user goals, track nutrition, and have a social leaderboard.',
    icon: Activity,
    color: 'green'
  }
];
