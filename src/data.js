import React from 'react';

// ── CNP shared data ───────────────────────────────────────────────
// CNP_PROJECTS feeds the Collabs grid (cardTitle / cardBy / cardImg) and ProjectModal (the rest).
// A project can be just { id, name, card* } until its media and copy exist: the modal shows the
// card image in place of the player and hides the Overview / Services panels it has no text for.
// The first entry (id "cnp") is the CNP reel: About's "Our Reel" plays it, the grid skips it.

const A = (p) => `${process.env.PUBLIC_URL}${p}`;

export const CNP_PROJECTS = [
  {
    id: "cnp",
    name: "Cool Nerdy People Reel",
    videoTitle: "",
    year: "Since 2024",
    vimeoDesktop: ["https://file.coolnerdypeople.com/videos/the_cool_nerdy_people_experience_reel_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/the_cool_nerdy_people_experience_reel_v1%20(1080p).mp4"],
    deskCover: [A("/assets/proyects/videos/thumbnailDesktop/others/cnp-Cover.jpg")],
    cover: [A("/assets/proyects/videos/thumbnail/others/cnp-Cover.png")],
    videoFill: [true],
    vimeoFill: [false],
    // palette
    bg: "#00BF63",
    fg: "#000000",
    accent: "#820cea",
  },
  {
    id: "barrios",
    name: "Call of Duty Mobile",
    cardTitle: "Barrios Latinos",
    cardBy: "CNP x COD:M",
    cardImg: A("/assets/project-cards/IMG_barrrios_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_barrrios.png"),
    videoTitle: "Barrios Latinos",
    year: "2026",
  deskCover: [A("/assets/proyects/videos/thumbnailDesktop/barrios/barrios-1.jpg"), A("/assets/proyects/videos/thumbnailDesktop/barrios/barrios-2.jpg")],
    cover: [A("/assets/proyects/videos/thumbnail/barrios/barrios-1.jpg"), A("/assets/proyects/videos/thumbnail/barrios/barrios-2.jpg")],
    videoFill: [true, true],
    vimeoFill: [true, true],
        vimeoDesktop: ["https://file.coolnerdypeople.com/videos/aftermovie_barrios_latinos_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/hero_barrios_latinos_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/aftermovie_barrios_latinos_9_16_v1%20(2160p).mp4","https://file.coolnerdypeople.com/videos/hero_barrios_latinos_9_16_v1%20(1080p).mp4"],
    // palette
    bg: "#000000",
    fg: "#000000",
    accent: "#820cea",
    services: ["Consumer Insights & Strategic Planning", "Creative Concept Development", "Visual Identity & Campaign Design", "Social Media Strategy & Content Creation", "Website Design & Development", "Video Production & Aftermovie"],
    //keywords: ["Gaming", "Latin America", "Culture", "Freestyle", "Entertainment"],
    desc: (
      <>
        For Activision’s Call of Duty: Mobile, we created Barrios Latinos, a culture-powered competitive platform merging freestyle and gaming. From strategy and creative development to content, community, and live experience design, we integrated leading talent including <a href="https://www.instagram.com/aczino_oficial/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Aczino</a>, <a href="https://www.instagram.com/marithearap/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Marithea</a> and <a href="https://www.instagram.com/elmenorroficial._free24.7/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>El Menor</a> directly into the gameplay, culminating in an epic live final in Mexico City to drive cultural relevance, fan engagement, and entertainment impact across Latin America.
      </>
    ),
  },
  {
    id: "depend",
    name: "Femenine Depend",
    cardTitle: "Celebra una vida plena",
    cardBy: "CNP x Femenine",
    cardImg: A("/assets/project-cards/IMG_femenine_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_femenine.png"),
    videoTitle: "Celebra Una Vida Plena",
    year: "2025-2026",
    
  videoFill: [true, true, true, true, true, true],
    deskCover: [A("/assets/proyects/videos/thumbnailDesktop/depend/depend-1.jpg"), A("/assets/proyects/videos/thumbnailDesktop/depend/depend-5.jpg"),  "",  A("/assets/proyects/videos/thumbnailDesktop/depend/depend-2.jpg"), A("/assets/proyects/videos/thumbnailDesktop/depend/depend-3.jpg"), A("/assets/proyects/videos/thumbnailDesktop/depend/depend-4.jpg")],
    vimeoDesktop: ["https://file.coolnerdypeople.com/videos/femenine_depend_celebra_una_vida_16_9_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/dependPodcast.mp4", A("/assets/proyects/videos/femenine/desktop/16X9_Femenine_Image.jpg"), "https://file.coolnerdypeople.com/videos/principal_depend_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/principal_femenine_depend_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/femenine_stand_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/depend_vive_una_vida_plena_9_16_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/dependPodcast.mp4", A("/assets/proyects/videos/femenine/mobile/19X6_Femenine_Image.jpg"), "https://file.coolnerdypeople.com/videos/principal_depend_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/principal_femenine_depend_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/femenine_stand_9_16_v1%20(1080p).mp4"],
    vimeoFill: [true, false, false, false, false, true],
    cover: [A("/assets/proyects/videos/thumbnail/depend/depend-1.jpg"), A("/assets/proyects/videos/thumbnail/depend/depend-5.jpg"),   "", A("/assets/proyects/videos/thumbnail/depend/depend-2.jpg"), A("/assets/proyects/videos/thumbnail/depend/depend-3.jpg"), A("/assets/proyects/videos/thumbnail/depend/depend-4.jpg")],
    bg: "#000000",
    fg: "#ffffff",
    accent: "#820cea",
    services: ["Consumer Insights & Campaign Strategy", "Creative Concept, Messaging & Integrated Campaign Development", "Campaign Visual Identity & Design System", "Celebrity Contracting, Management & Direction", "Full-Service Production & Post-Production", "Video Podcast Development & Production", "Experiential Marketing & BTL Activation"],
    //keywords: ["360 Campaign", "Branding", "Celebrity Endorsement", "Cultural Conversations", "Women Empowerment"],
    desc: (
      <>
        For Femenine Depend, we developed a 360° campaign designed to reframe the conversation around incontinence. We built a partnership with two Mexican prominent public figures, <a href="https://www.instagram.com/luzelenaglezz/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Luz Elena González</a> and <a href="https://www.instagram.com/paolarojas/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Paola Rojas</a> as brand ambassadors, strategically leveraging their credibility and cultural relevance across a TV ad, a six-episode video podcast, OOH, BTL activation, digital content and brand assets to launch a new product line, reduce stigma, and build trust with women.
      </>
    ),
  },
  {
    id: "costa",
    name: "Costa Coffee",
    cardTitle: "Digitechon 2025 AR Takeover",
    cardBy: "CNP x Costa Coffee",
    cardImg: A("/assets/project-cards/IMG_costa coffe_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_costa coffe.png"),
    videoTitle: "Digitechon 2025 Augmented Reality Takeover",
    year: "2025",
   videoFill: [true],
    vimeoFill: [false],
    deskCover: [A("/assets/proyects/videos/thumbnailDesktop/others/costa-Cover.jpg")],
    
    vimeoDesktop: ["https://file.coolnerdypeople.com/videos/costa_coffee_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/costa_coffee_v1%20(1080p).mp4"],
    cover: [A("/assets/proyects/videos/thumbnail/others/costa-Cover.jpg")],
    bg: "#000000",
    fg: "#ffffff",
    accent: "#820cea",
    services: ["Creative Concept & Experience Strategy", "Immersive Experience Design", "Augmented Reality Design & Development", "UX/UI Design", "End-to-End Technology Development", "On-Site Activation & Technical Execution"],
    //keywords: ["Augmented Reality", "Brand Activation", "Creative Technology", "Immersive Experience", "Digital Transformation"],
    desc: "For Costa Coffee, we transformed a traditional event into an immersive augmented reality experience. Instead of relying on screens, we created a digital AR takeover of the entire venue, inviting guests to unlock and explore the brand universe through a QR code. The activation achieved a 99% scan rate, turning brand presence into memorable interaction.",
  },
  {
    id: "axe",
    name: "AXE",
    cardTitle: "Axess — App",
    cardBy: "CNP x Axe",
    cardImg: A("/assets/project-cards/IMG_axe_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_axe.png"),
    videoTitle: "Axess App",
    year: "2024",
    
     vimeoDesktop: ["https://file.coolnerdypeople.com/videos/axess_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/axess_v1%20(1080p).mp4"],
  videoFill: [true],
    vimeoFill: [false],
    deskCover: [A("/assets/proyects/videos/thumbnailDesktop/others/axe-Cover.jpg")],
    cover: [A("/assets/proyects/videos/thumbnail/others/axe-Cover.jpg")],
    bg: "#000000",
    fg: "#ffffff",
    accent: "#820cea",
    services: ["Creative Technology Strategy & Concept", "Gamified Experience, UX/UI & Product Design", "End-to-End App Development & Systems Integration", "Platform Deployment, Management & Optimization", "Rewards, Referral & Engagement Mechanics"],
    //keywords: ["Advergaming", "Music Festivals", "Metaverse", "Brand Loyalty", "Gen Z"],
    desc: "For AXE, we created the AXESS app, the first brand metaverse in Latin America: a gamified digital ecosystem designed to turn engagement into real access to music and culture. Through avatar customization, mini-games, virtual goods, referral mechanics, and rewards, users unlocked concert tickets, VIP experiences, Meet & Greets, and access to AXE-sponsored events",
  },
  {
    id: "sams",
    name: "Sam's Club",
    cardTitle: "Mi gran jugada",
    cardBy: "CNP x Sam's Club",
    cardImg: A("/assets/project-cards/IMG_mi gran jugada_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_mi gran jugada.png"),
    videoTitle: "Mi Gran Jugada Hot Sale 2026",
    year: "2026",
   videoFill: [true, true, true, false],
    deskCover: [A("/assets/proyects/videos/thumbnailDesktop/sams/sams-1.jpg"), A("/assets/proyects/videos/thumbnailDesktop/sams/sams-2.jpg"), A("/assets/proyects/videos/thumbnailDesktop/sams/sams-3.jpg"), A("/assets/proyects/videos/thumbnailDesktop/sams/sams-4.jpg")],
    vimeoDesktop: ["https://file.coolnerdypeople.com/videos/sam's_preventa_16_9_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/samsclub_ls_v1%20(2160p).mp4", "https://file.coolnerdypeople.com/videos/sam's_warm_up_influencer_16_9_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/sam's_club_paco_de_miguel_botanas_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/sam's_preventa_9_16_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/sam's_club_ls_9_16_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/sam's_warm_up_influencer_9_16_v1%20(1080p).mp4", "https://file.coolnerdypeople.com/videos/sam's_club_paco_de_miguel_botanas_v1%20(1080p).mp4"],
    cover: [A("/assets/proyects/videos/thumbnail/sams/sams-4.jpg"), A("/assets/proyects/videos/thumbnail/sams/sams-1.jpg"), A("/assets/proyects/videos/thumbnail/sams/sams-3.jpg"), A("/assets/proyects/videos/thumbnail/sams/sams-2.jpg")],
    vimeoFill: [true, true, true, false],
    bg: "#000000",
    fg: "#ffffff",
    accent: "#820cea",
    services: ["Campaign Creativity & Storytelling", "Talent Casting, Contracting & Direction", "Full-Service Production & Post-Production", "AI-Powered Content Production", "Livestream Creative, Production & Execution", "Original Jingle Concept, Composition & Production"],
    //keywords: ["Retail", "Celebrity Endorsement", "Branded Entertainment", "Hot Sale Seasonality", "Omnichannel"],
    desc: (
      <>
        For Sam’s Club Hot Sale 2026 seasonality, we developed an integrated branded entertainment campaign featuring top Mexican talent: digital comedian and creator <a href="https://www.instagram.com/pacodemiguel/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Paco de Miguel</a>, iconic soccer broadcaster <a href="https://www.instagram.com/cmartinolimx/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Christian Martinoli</a>, and former football star and commentator <a href="https://www.instagram.com/garciaposti/?hl=es-la" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", fontWeight: 700 }}>Luis García</a>. Blending storytelling, humor, soccer, and membership benefits, the omnichannel experience culminated in the first Scan & Go Cup: a live activation transformed into content, competition, and meaningful audience engagement.
      </>
    ),
  },
  {
    id: "elfin",
    name: "Sam's Club",
    videoTitle: "El Fin Irresistible",
    cardTitle: "El fin irresistible",
    cardBy: "CNP x Sam's Club",
    cardImg: A("/assets/project-cards/IMG_Jaime camil_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_Jaime camil.png"),
    vimeoDesktop: ["https://file.coolnerdypeople.com/videos/Sams%20recap-vertical.mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/Sams%20recap-vertical.mp4"],
    vimeoFill: [false],
    // palette
    bg: "#000000",
    fg: "#ffffff",
    accent: "#820cea",
    services: ["Creative Strategy",  "Creative Direction & Concept Development", "Experiential Marketing", "Cultural Partnerships", "Celebrity & Talent Booking", "Live Entertainment Production", "Event Design & Execution", "Show Direction & Production",],
    //keywords: ["Retail", "Celebrity Endorsement", "Branded Entertainment", "Hot Sale Seasonality", "Omnichannel"],
    desc: (
      <>
        We transformed one of Mexico’s biggest retail moments into an exclusive cultural experience for Sam’s Club members. From creative concept and talent booking to full-scale concert production, we brought Los Ángeles Azules to the stage for a celebration that connected music, membership and commerce. The experience delivered historic sales and attendance records, reinforcing the value of membership and the power of live entertainment as a business driver.
      </>
    ),
  },
  {
    id: "verdansk",
    name: "Call of Duty Mobile",
    videoTitle: "Señal Verdansk",
    cardTitle: "Señal Verdansk",
    cardBy: "CNP x COD:M",
    vimeoDesktop: ["https://file.coolnerdypeople.com/videos/16x9_master_se%C3%91al_verdansk_aftermovie_v1%20(1080p).mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/9x16_master_se%C3%91al_verdansk_aftermovie_v1%20(1080p).mp4"],
    
    cardImg: A("/assets/project-cards/IMG_verdansk_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_verdansk.png"),
    // palette
    bg: "#000000",
    fg: "#000000",
    accent: "#820cea",
    services: ["Brand & Creative Strategy", "Creative Direction & Concept Development", "Integrated Campaign Development", "Cultural Partnerships", "Social Media Strategy & Content Production", "Talent & Creator Management", "Esports & Tournament Management", "Live Streaming & Broadcast Production", "Experiential Marketing", "Event Design & Production", "Film & Post-Production"],
    //keywords: ["Retail", "Celebrity Endorsement", "Branded Entertainment", "Hot Sale Seasonality", "Omnichannel"],
    desc: (
      <>
        To celebrate Call of Duty: Mobile’s seventh anniversary and the arrival of Verdansk, we conceived and produced an integrated campaign that brought gaming, entertainment and Latin American pop culture together. We forged strategic partnerships with Dr. Simi, McCormick, Stori, Moco de Gorila, Wisin el Perro, French, BAIT and Nacional Monte de Piedad to create an unexpected Battle Royale featuring iconic brand mascots. From digital storytelling and a live-streamed tournament to a fully immersive live experience, we turned a game launch into a cultural phenomenon, expanding the franchise’s relevance beyond gaming.
      </>
    ),
  },
  {
    id: "techweek",
    name: "México Techweek",
    videoTitle: "Imagining Better Futures with AI Cool Nerdy People | Mexico Tech Week",
    cardTitle: "",
    cardBy: "CNP x México Techweek",
        vimeoDesktop: ["https://file.coolnerdypeople.com/videos/TechWeek_16_9.mp4"],
    vimeoMobile: ["https://file.coolnerdypeople.com/videos/TechWeek_9_16.mp4"],
    
    cardImg: A("/assets/project-cards/IMG_techweek_Hover.png"),
    cardBase: A("/assets/project-cards/IMG_techweek.png"),
    // palette
    bg: "#000000",
    fg: "#ffffff",
    accent: "#820cea",
        services: ["Strategic Planning", "Creative Direction & Concept Development", "Thought Leadership & Content Strategy", "Speaker Curation & Management", "Immersive & Audiovisual Production", "Event Design & Production"],
    //keywords: ["Retail", "Celebrity Endorsement", "Branded Entertainment", "Hot Sale Seasonality", "Omnichannel"],
    desc: (
      <>
      As part of Mexico Tech Week, we conceived and produced an immersive experience exploring the intersection of creativity, technology and human potential. In partnership with Auditorio Nacional, we brought together business leaders, creative minds and technology experts to challenge conventional narratives around AI and imagine more optimistic futures. Through an immersive keynote, multidisciplinary conversations and live music, we created a platform for thought leadership, meaningful connections and collective imagination.
      </>
    ),
  },
];

export const CNP_SOCIAL = [
  {
    id: "linkedin",
    label: "CNP on LinkedIn",
    href: "https://www.linkedin.com/",
  },
    {
    id: "spacer",
    label: "",
    href: "",
  },
  {
    id: "instagram",
    label: "CNP on Instagram",
    href: "https://www.instagram.com/",
  },

];
