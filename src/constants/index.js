const navLinks = [
  {
    name: "Home",
    link: "/",
  },
  {
    name: "Work",
    link: "/work",
  },
  {
    name: "Experience",
    link: "/about#experience",
  },
  {
    name: "Skills",
    link: "/skills",
  },
  // {
  //   name: "Testimonials",
  //   link: "/testimonials",
  // },
];

const words = [
  { text: "Ideas", imgPath: "/images/ideas.svg" },
  { text: "Concepts", imgPath: "/images/concepts.svg" },
  { text: "Designs", imgPath: "/images/designs.svg" },
  { text: "Code", imgPath: "/images/code.svg" },
  { text: "Ideas", imgPath: "/images/ideas.svg" },
  { text: "Concepts", imgPath: "/images/concepts.svg" },
  { text: "Designs", imgPath: "/images/designs.svg" },
  { text: "Code", imgPath: "/images/code.svg" },
];

// First job: Obo Technologies, March 2020. Experience is counted in full years from here,
// so it ticks up automatically every March.
const CAREER_START = new Date(2020, 2, 1);

const getYearsOfExperience = (now = new Date()) => {
  let years = now.getFullYear() - CAREER_START.getFullYear();
  const beforeAnniversary =
    now.getMonth() < CAREER_START.getMonth() ||
    (now.getMonth() === CAREER_START.getMonth() && now.getDate() < CAREER_START.getDate());
  if (beforeAnniversary) years -= 1;
  return years;
};

const yearsOfExperience = getYearsOfExperience();

const counterItems = [
  { value: yearsOfExperience, suffix: "+", label: "Years of Experience" },
  { value: 15, suffix: "+", label: "Satisfied Clients" },
  { value: 25, suffix: "+", label: "Completed Projects" },
  { value: 90, suffix: "%", label: "Client Retention Rate" },
];

const logoIconsList = [
  {
    imgPath: "/images/logos/company-logo-1.png",
  },
  {
    imgPath: "/images/logos/company-logo-2.png",
  },
  {
    imgPath: "/images/logos/company-logo-3.png",
  },
  {
    imgPath: "/images/logos/company-logo-4.png",
  },
  {
    imgPath: "/images/logos/company-logo-5.png",
  },
  {
    imgPath: "/images/logos/company-logo-6.png",
  },
  {
    imgPath: "/images/logos/company-logo-7.png",
  },
  {
    imgPath: "/images/logos/company-logo-8.png",
  },
  {
    imgPath: "/images/logos/company-logo-9.png",
  },
  {
    imgPath: "/images/logos/company-logo-10.png",
  },
  {
    imgPath: "/images/logos/company-logo-11.png",
  },
];

const abilities = [
  {
    imgPath: "/images/seo.png",
    title: "Quality Focus",
    desc: "Delivering high-quality results while maintaining attention to every detail.",
  },
  {
    imgPath: "/images/chat.png",
    title: "Reliable Communication",
    desc: "Keeping you updated at every step to ensure transparency and clarity.",
  },
  {
    imgPath: "/images/time.png",
    title: "On-Time Delivery",
    desc: "Making sure projects are completed on schedule, with quality & attention to detail.",
  },
];

const techStackImgs = [
  {
    name: "React Developer",
    imgPath: "/images/logos/react.png",
  },
  {
    name: "Python Developer",
    imgPath: "/images/logos/python.svg",
  },
  {
    name: "Backend Developer",
    imgPath: "/images/logos/node.png",
  },
  {
    name: "Interactive Developer",
    imgPath: "/images/logos/three.png",
  },
  {
    name: "Project Manager",
    imgPath: "/images/logos/git.svg",
  },
];

const techStackIcons = [
  {
    name: "React Developer",
    modelPath: "/models/react_logo-transformed.glb",
    scale: 1,
    rotation: [0, 0, 0],
  },
  {
    name: "Python Developer",
    modelPath: "/models/python-transformed.glb",
    scale: 0.8,
    rotation: [0, 0, 0],
  },
  {
    name: "Backend Developer",
    modelPath: "/models/node-transformed.glb",
    scale: 5,
    rotation: [0, -Math.PI / 2, 0],
  },
  {
    name: "Interactive Developer",
    modelPath: "/models/three.js-transformed.glb",
    scale: 0.05,
    rotation: [0, 0, 0],
  },
  {
    name: "Project Manager",
    modelPath: "/models/git-svg-transformed.glb",
    scale: 0.05,
    rotation: [0, -Math.PI / 4, 0],
  },
];

const expCards = [
  {
    review: "Technical expertise to Empay project, & EmpayMart - React Native Mobile App.",
    imgPath: "/images/client10.png",
    logoPath: "/images/logo4.svg",
    title: "Fullstack Developer - Java | DevOps | React Native",
    date: "October 2025 - Till | The Emirates Credit Information Company Ltd, Dubai, UAE",
    responsibilities: [
      "Develop and maintain high-performance Java applications using Spring Boot framework.",
      "Design and implement RESTful APIs and ensure seamless integration with other systems and third-party services.",
      "Implement CI/CD pipelines using Azure DevOps for automated builds, testing, and deployment.",
      "Collaborate with cross-functional teams to optimize application performance and scalability."
    ],
  },
  {
    review: "Aswin Andro brought creativity and technical expertise to the team. His work has been invaluable in delivering faster experiences.",
    imgPath: "/images/exp1.png",
    logoPath: "/images/logo1.png",
    title: "FullStack Developer - API & Cloud",
    date: "July 2022 - May 2025 | Acrocede Technologies Pvt. Limited, India",
    responsibilities: [
      "Developed  APIs using Java Spring Boot,  Kong,  Mulesoft Anypoint Platform, streamlining integration processes for Core Banking",
      "Worked closely with cross-functional teams on cloud deployments and system tuning.",
      "Oracle Cloud, AWS, Azure DevOps, Continuous Integration and Deployment of API’s",
      "Led cloud-backed application optimizations improving system throughput by 35%.",
    ],
  },
  {
    review: "Andro’s contributions to Eveara's web applications have been outstanding. He approaches challenges with a problem-solving mindset.",
    imgPath: "/images/exp2.png",
    logoPath: "/images/logo2.png",
    title: "Full Stack Developer ",
    date: "June 2021 - December 2022 | Techversant InfoTech Pvt. Limited, India",
    responsibilities: [
      "Implemented responsive design principles to ensure optimal user experience across devices.",
      "Applied DevOps principles for early bug identification and release testing.Developed and optimized web interfaces and backend services using ReactJS, MSSQL Server, and Node.js.",
      "Eveara Music Distribution Platform - Worked with backend engineers to integrate APIs seamlessly with the frontend, ensuring high availability and performance.",
      "API Development . FaaS, Lambda ServerlessCloud Migration: migration of existing applications and infrastructure to AWS, optimizing it with the Docker ecosystem.",
    ],
  },
  {
    review: "Andro’s work on Obo’s MERN Stack projects brought a high level of quality and efficiency. He delivered solutions that enhanced our mobile experience & meet our product goals.",
    imgPath: "/images/exp3.png",
    logoPath: "/images/logo3.png",
    title: "FullStack Developer - MERN & React Native",
    date: "March 2020 - June 2021 | Obo Technologies Pvt. Limited, India",
    responsibilities: [
      "AI-powered virtual assistant - designed to handle customer inquiries, MERN Stack – Python NLTK",
      "Developed KumariKalvi.com, a one-stop solution for simplified online admissions, streamlining enrollments by 40%. AWS Cloud – S3 Bucket, Lambda Functions, Router – Cloud Systems",
      "Developed backend services in Node.js and Express.js, API - Development increasing app efficiency by 30%.",
    ],
  },
];

const expLogos = [
  {
    name: "logo1",
    imgPath: "/images/logo1.png",
  },
  {
    name: "logo2",
    imgPath: "/images/logo2.png",
  },
  {
    name: "logo3",
    imgPath: "/images/logo3.png",
  },
];

const testimonials = [

  {
    name: "Java - Spring Boot",
    mentions: "@estherhoward",
    review:
      "",
    imgPath: "/images/client1.png",
  },

  {
    name: "ReactJS",
    mentions: "@estherhoward",
    review:
      "",
    imgPath: "/images/client1.png",
  },
  {
    name: "MuleSoft API ",
    mentions: "@wadewarren",
    review:
      '',
    imgPath: "/images/client3.png",
  },
  {
    name: "KONG API ",
    mentions: "@guyhawkins",
    review:
      "",
    imgPath: "/images/client2.png",
  },
  {
    name: "AWS Web Services",
    mentions: "@marvinmckinney",
    review:
      '',
    imgPath: "/images/client5.png",
  },
  {
    name: "Oracle Cloud Infrastructure",
    mentions: "@floydmiles",
    review:
      "",
    imgPath: "/images/client4.png",
  },
  {
    name: "Azure",
    mentions: "@floydmiles",
    review:
      "",
    imgPath: "/images/client4.png",
  },
  {
    name: "React Native",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "Tailwind CSS",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "Mongo DB",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "SQL / No SQL",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "WSO2",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "DevOps & CI/CD",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "Node JS",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "RESTAPI / GraphQL / SOAP ",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },
  {
    name: "Git & Version Control",
    mentions: "@albertflores",
    review:
      "",
    imgPath: "/images/client6.png",
  },


];

const services = [
  {
    icon: "/images/icons/architecture.svg",
    title: "System Architecture & Planning",
    review: "Designing scalable, secure, and high-availability systems with modern architecture patterns.",
  },
  {
    icon: "/images/icons/frontend.svg",
    title: "Web Application Development",
    review: "Building responsive, high-performance web applications with modern frameworks.",
  },
  {
    icon: "/images/icons/mobile-dev.svg",
    title: "Mobile Application Development",
    review: "Developing native and cross-platform mobile apps with seamless user experiences.",
  },
  {
    icon: "/images/icons/cloud.svg",
    title: "Cloud Deployment & DevOps",
    review: "Cloud-native deployments, CI/CD automation, monitoring, and scaling for reliability.",
  },
  {
    icon: "/images/icons/backend.svg",
    title: "API & Backend Engineering",
    review: "Secure and efficient REST/GraphQL APIs, microservices, and backend systems.",
  },
  {
    icon: "/images/icons/consulting.svg",
    title: "Consulting & Technical Leadership",
    review: "Guiding teams with technical strategy, architecture reviews, and modernization.",
  },
];


const socialImgs = [
  {
    name: "insta",
    imgPath: "/images/insta.png",
    link: "https://www.instagram.com/andro_keys/",
  },
  {
    name: "fb",
    imgPath: "/images/fb.png",
    link: ""
  },
  {
    name: "x",
    imgPath: "/images/x.png",
    link: "",
  },
  {
    name: "linkedin",
    imgPath: "/images/linkedin.png",
    link: "https://www.linkedin.com/in/aswin-andro/",
  },
];

const skillsData = [
  {
    category: "Languages",
    icon: "/images/icons/code.svg",
    skills: ["Java [8-25]", "J2EE", "Node.js", "Python", "TypeScript", "JavaScript"],
  },
  {
    category: "Frameworks",
    icon: "/images/icons/framework.svg",
    skills: ["Spring Boot", "Spring MVC", "Hibernate", "NestJS", "Express.js", "Mulesoft", "KONG API", "Fastify", "FastAPI", "Flask"],
  },
  {
    category: "Frontend",
    icon: "/images/icons/frontend.svg",
    skills: ["React.js", "Angular", "Next.js", "React Native", "HTML5", "CSS3", "Tailwind"],
  },
  {
    category: "AI & LLMs",
    icon: "/images/icons/ai.svg",
    skills: [
      "LangChain",
      "LangGraph",
      "LlamaIndex",
      "RAG Pipelines",
      "AI Agents & Tool Calling",
      "MCP",
      "Claude API",
      "OpenAI API",
      "Embeddings & Vector Search",
      "Hugging Face",
      "PyTorch",
      "Deep Learning",
      "Prompt Engineering",
      "Fine-tuning (LoRA)",
      "LLM Evals",
    ],
  },
  {
    category: "Databases",
    icon: "/images/icons/database.svg",
    skills: ["MongoDB", "MySQL", "PostgreSQL", "Oracle", "SQL Server", "DynamoDB", "Firebase", "GraphQL", "pgvector", "Pinecone", "ChromaDB"],
  },
  {
    category: "Cloud & DevOps",
    icon: "/images/icons/cloud.svg",
    skills: ["AWS", "Azure", "Oracle Cloud", "Docker", "Kubernetes", "GitHub Actions", "CI/CD", "Terraform", "Ansible", "Jenkins", "Helm"],
  },
  {
    category: "Architecture & Patterns",
    icon: "/images/icons/architecture.svg",
    skills: ["Microservices", "Event-Driven", "DDD", "API Gateway", "RabbitMQ", "Kafka", "Bulkhead", "Circuit Breaker", "Caching"],
  },
  {
    category: "Observability & Logging",
    icon: "/images/icons/observability.svg",
    skills: ["Prometheus", "Grafana", "ELK Stack"],
  },
  {
    category: "Testing & Quality",
    icon: "/images/icons/testing.svg",
    skills: ["JUnit", "Jest", "MUnit", "JMeter", "Penetration Testing"],
  },
  {
    category: "Payments & Security",
    icon: "/images/icons/security.svg",
    skills: ["PCI DSS", "Tokenization", "OAuth2", "JWT", "TLS 1.3", "AES", "OWASP Top 10"],
  },
];

const projects = [
  {
    title: "Empay",
    subtitle: "Digital Payment & Commerce Platform",
    description:
      "Fullstack developer building microservices architecture with Java Spring Boot for The Emirates Credit Information Company. Led CI/CD pipelines via Azure DevOps, deployed scalable backend services and React Native mobile app features.",
    tech: ["Java", "Spring Boot", "Microservices", "React Native", "Azure DevOps", "Docker"],
    url: "https://www.empay.ae/",
    playStore: "https://play.google.com/store/apps/details?id=com.empay.android",
    category: "Enterprise",
    color: "#a855f7",
    icon: "/images/svgs/cloud-deploy.svg",
    image: "/images/project-empay.png",
  },
  {
    title: "ROHiM",
    subtitle: "Rays of Hope International Ministries",
    description:
      "Built the official mobile app and website for ROHiM ministry — integrating YouTube API v3 for live sermon streaming and Google Calendar API for event scheduling. Cross-platform React Native app with real-time notifications.",
    tech: ["React Native", "YouTube API v3", "Calendar API", "Node.js", "Firebase"],
    url: "https://robertronald.com/",
    playStore: "https://play.google.com/store/apps/details?id=com.andro5.rohimraysofhopeinternationalministriesapp",
    category: "Mobile App",
    color: "#6366f1",
    icon: "/images/svgs/layers-animated.svg",
    image: "/images/project-rohim.png",
  },
  {
    title: "Hope International Ministries",
    subtitle: "Church Website & Community Platform",
    description:
      "Designed and developed the church website for Hope International Ministries — event management, sermon archives, and community engagement features with a clean, accessible design.",
    tech: ["React", "Node.js", "Responsive Design", "CMS"],
    url: "https://www.hope-im.org/",
    category: "Web App",
    color: "#22c55e",
    icon: "/images/svgs/shield-check.svg",
    image: "/images/project-hopeim.png",
  },
  {
    title: "Eveara",
    subtitle: "Music Distribution Platform",
    description:
      "Full stack development for Eveara's white-label music distribution platform. Built responsive web interfaces with React, backend APIs with Node.js & FastAPI, and MSSQL database layer for artists, labels, and partners.",
    tech: ["React", "React Native", "Node.js", "FastAPI", "MSSQL", "Expo"],
    url: "https://eveara.com/",
    category: "Platform",
    color: "#ec4899",
    icon: "/images/svgs/code-animated.svg",
    image: "/images/project1.png",
  },
  {
    title: "Berlin Packaging",
    subtitle: "International E-Commerce Portal",
    description:
      "Contributed to the international web platform for Berlin Packaging Europe — building performant frontend components and integrating backend services for a global packaging supplier.",
    tech: ["React", "TypeScript", "REST APIs", "CMS Integration"],
    url: "https://berlinpackaging.eu/en-international",
    category: "E-Commerce",
    color: "#f59e0b",
    icon: "/images/svgs/server-api.svg",
    image: "/images/project-berlin.png",
  },
  {
    title: "Lighthouse Revival Church",
    subtitle: "Church Website & Community Platform",
    description:
      "Designed and developed the church website with event management, sermon archives, and community engagement features. Clean, accessible design optimized for all devices.",
    tech: ["React", "Node.js", "Responsive Design", "CMS"],
    url: "https://lighthouserevivalchurch.com/",
    category: "Web App",
    color: "#22c55e",
    icon: "/images/svgs/shield-check.svg",
    image: "/images/project-lighthouse.png",
  },
  {
    title: "HolyLand TV",
    subtitle: "Live Streaming Platform",
    description:
      "FullStack development for HolyLand TV — real-time live streaming infrastructure with adaptive bitrate, chat integration, and multi-device playback support.",
    tech: ["Node.js", "WebSockets", "FFmpeg", "React", "AWS"],
    category: "Streaming",
    color: "#ef4444",
    icon: "/images/svgs/cloud-deploy.svg",
    image: "/images/project4.png",
  },
];

export {
  words,
  abilities,
  logoIconsList,
  counterItems,
  yearsOfExperience,
  expCards,
  expLogos,
  testimonials,
  services,
  socialImgs,
  techStackIcons,
  techStackImgs,
  navLinks,
  skillsData,
  projects,
};
