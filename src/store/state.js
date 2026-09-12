// Global app state: `store` and `checkoutState`. Unchanged in shape/behavior.



export const store = {
    products:[], offers:[], cart:[], orders:[], bookings:[], users:[], deliverySlabs:[], deliveryDaysSlabs:[], weightSlabs:[], reviews:[], faqs:[], policies:[],
    currentUser:null, isAdmin:false,
  heroSlides:[], categories:[],
  content:{
    headerCategories: [],
    heroTag:'Pure · Traditional · Wood Pressed',
    heroTitle:'Cold Pressed Oils\nfrom Vadavalli\'s Heart',
    heroSubtitle:'Handcrafted in traditional marachekku method — no chemicals, no heat, no shortcuts.',
    featuresEyebrow: 'The GSR Standard',
    featuresTitle: 'Uncompromising Purity in Every Drop',
    featuresSubtitle: 'Why generations of families across Coimbatore choose our authentic wood-pressed oils.',
    featuresList: [
      {icon: '🪵', title: 'Traditional Marachekku Press', desc: 'Extracted using ancient wooden chekku methods at low RPMs — maximum flavor, aroma, and purity.'},
      {icon: '❤️', title: 'Heart-Healthy & Nutrient Rich', desc: 'Zero heat means zero nutrient loss. Vital antioxidants and essential fatty acids remain fully intact.'},
      {icon: '🌱', title: '100% Raw & Unblended', desc: 'No chemical solvents, no preservatives. Pure premium seeds sourced directly from local farmers.'},
      {icon: '🛵', title: 'Express Coimbatore Delivery', desc: 'Fresh from our Vadavalli mill to your doorstep. Free shipping on orders above ₹500.'},
      {icon: '💬', title: 'Instant WhatsApp Support', desc: 'Custom quantities or bulk orders? Connect with us directly on WhatsApp for personal service.'},
      {icon: '🏛️', title: 'Authentic Heritage Since 1999', desc: 'Over two decades of uncompromising trust from a proud first-generation family business.'}
    ],
    aboutTitle:'GSR Oil Mill — A Family Legacy Since 1999',
    aboutP1:'Nestled in Vadavalli, Coimbatore, GSR Oil Mill has been the trusted source for pure wood-pressed oils since 1999.',
    aboutP2:'From our farm to your kitchen, every oil carries the aroma, flavor, and health benefits that only cold pressing can deliver.',
    aboutP3:'',
    aboutBlocks:[
      {title:'We are First Generation Entrepreneurs',desc:'We started GSR Oil Mill with one mission: deliver pure, chemical-free wood-pressed oils to families across Coimbatore. Founded by G. Sudhakar M.E., MBA — a farmer at heart — our journey began in 1999 in Vadavalli.',img:''},
      {title:'What We Strive To Do?',desc:'With growing awareness about healthy eating, we recognized that oils form a major part of our daily health. We use the traditional marachekku method to press oils at low RPM — preserving every nutrient, flavour, and aroma nature intended.',img:''},
      {title:'How We Stand Out?',desc:'We have never compromised on quality. Our seeds are sourced directly from local Tamil Nadu farmers. We never blend, never refine, and never add chemicals. What you get is oil exactly as your grandparents\' generation trusted.',img:''}
    ],
    stat1:'25+', stat2:'2000+', stat3:'8+',
    contactAddress:'Kuber Complex, Ajjanur Road, Vadavalli, Coimbatore – 641 041, Tamil Nadu',
    contactPhone:'+91 97865 65117',
    contactEmail:'info@gsroil.in',
    contactHours:'Mon–Sat: 8AM – 7PM | Sunday: 9AM – 2PM',
    contactEyebrow:'Get In Touch', contactTitle:'Contact & Locate Us', contactSubtitle:'Visit our Vadavalli mill or reach out to us directly.',
    storeInfoTitle:'Store Information',
    branchesEyebrow:'Our Locations', branchesTitle:'Visit Our Branches', branchesSubtitle:'Find your nearest GSR Oil Mill branch',
    shopEyebrow:'Our Collection', shopTitle:'Shop Pure Wood Pressed Oils', shopSubtitle:'All oils freshly pressed at our Vadavalli unit',
faqEyebrow:'Help Center', faqTitle:'Frequently Asked Questions', faqSubtitle:'Answers to everything about our oils, orders and delivery.',
    vpHeaderTitle:'🎁 Value Packs', vpHeaderSubtitle:'Save more with our specially curated bundle deals — bulk savings on pure wood pressed oils', vpBadge1:'💰 Best Value', vpBadge2:'🚚 Free Delivery', vpBadge3:'🌿 100% Pure',
    facebookUrl:'', instagramUrl:'', youtubeUrl:'',
upiId:'gsroilmill@upi', upiName:'GSR Oil Mill', upiQrUrl:'',
    // Online payment gateway toggle. Defaults to false (disabled) until the admin
    // explicitly turns it on in the Razorpay Settings module. Mutually exclusive
    // with enableUpi (manual QR) -- enforced server-side and in both admin editors.
    enableRazorpay: false,
    // Which payment methods to offer inside the Razorpay checkout widget.
    // UPI ships enabled today; card/netbanking/wallet are placeholders for
    // when those methods are actually activated on the Razorpay account --
    // flipping these on here alone does NOT activate them on Razorpay's side.
    razorpayMethods: { upi: true, card: false, netbanking: false, wallet: false },
shopPincode:'641041',    logoUrl:'', logoText:'GSR Oil Mill', logoSubtitle:'Vadavalli · Since 1999',
    promoText:'Traditional Goodness Delivered Free Above ₹500 →',
    deliveryCharge:50, freeDeliveryAbove:499, shopLat: '11.0267', shopLng: '76.9200'
  }
};
export let checkoutState = {
  address: '', pincode: '', lat: null, lng: null,
  customerLat: null, customerLng: null,
  distanceKm: null,
  subtotal: 0, baseDelivery: 0, weightCharge: 0, finalTotal: 0,
  cartSnapshot: [], paymentMethod: 'cod',
  shippingMode: 'surface', delhiveryOptions: null, isDelhivery: false,
  billNo: null
};
