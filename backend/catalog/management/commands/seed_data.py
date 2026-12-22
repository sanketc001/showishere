"""Demo catalogue used by `manage.py seed`. Day offsets are relative to the seed date."""

CITIES = [
    ("Mumbai", "Maharashtra", True), ("Delhi", "Delhi", True), ("Bengaluru", "Karnataka", True),
    ("Hyderabad", "Telangana", True), ("Ahmedabad", "Gujarat", True), ("Pune", "Maharashtra", True),
    ("Chennai", "Tamil Nadu", True), ("Kolkata", "West Bengal", True), ("Goa", "Goa", False),
    ("Jaipur", "Rajasthan", False), ("Lucknow", "Uttar Pradesh", False), ("Chandigarh", "Chandigarh", False),
    ("Kochi", "Kerala", False), ("Indore", "Madhya Pradesh", False), ("Bhubaneswar", "Odisha", False),
    ("Guwahati", "Assam", False), ("Siliguri", "West Bengal", False), ("Durgapur", "West Bengal", False),
    ("Agartala", "Tripura", False), ("Shillong", "Meghalaya", False), ("Nagpur", "Maharashtra", False),
    ("Surat", "Gujarat", False), ("Visakhapatnam", "Andhra Pradesh", False), ("Mysuru", "Karnataka", False),
]


# Every city an organizer can pick for a venue (list from the organizer team, Dec 2026).
ALL_CITIES = [
    "Agartala", "Agra", "Ahmedabad", "Aizawl", "Ajmer", "Akola", "Alappuzha", "Aligarh", "Alipurduar",
    "Alwar", "Ambala", "Amravati", "Amritsar", "Anand", "Anantapur", "Asansol", "Aurangabad", "Ayodhya",
    "Balasore", "Ballari", "Balurghat", "Bankura", "Bareilly", "Batala", "Bathinda", "Belagavi", "Bengaluru",
    "Barrackpore", "Berhampore", "Berhampur", "Bhagalpur", "Bharatpur", "Bharuch", "Bhavnagar", "Bhilai",
    "Bhilwara", "Bhiwani", "Bhopal", "Bhubaneswar", "Bhuj", "Bidar", "Bikaner", "Bilaspur", "Bokaro",
    "Chandigarh", "Chennai", "Coimbatore", "Cooch Behar", "Cuddalore", "Cuttack", "Darbhanga", "Darjeeling",
    "Davanagere", "Dehradun", "Delhi", "Deoghar", "Dewas", "Dhanbad", "Dharamshala", "Dibrugarh", "Durg",
    "Durgapur", "Erode", "Faridabad", "Gandhinagar", "Gangtok", "Gaya", "Ghaziabad", "Gorakhpur", "Guntur",
    "Gurugram", "Guwahati", "Gwalior", "Haldwani", "Haridwar", "Hassan", "Hazaribagh", "Hisar", "Hoshiarpur",
    "Howrah", "Hubballi", "Hyderabad", "Imphal", "Indore", "Itanagar", "Jabalpur", "Jaipur", "Jalandhar",
    "Jalgaon", "Jalpaiguri", "Jammu", "Jamnagar", "Jamshedpur", "Jhansi", "Jodhpur", "Jorhat", "Kakinada",
    "Kalaburagi", "Kalyani", "Kannur", "Kanpur", "Karnal", "Khandwa", "Kishangarh", "Kochi", "Kohima",
    "Kolhapur", "Kolkata", "Kollam", "Kota", "Kottayam", "Kozhikode", "Kurnool", "Latur", "Leh", "Lucknow",
    "Ludhiana", "Madurai", "Malappuram", "Malda", "Manali", "Mangaluru", "Margao", "Mathura", "Meerut",
    "Mehsana", "Mohali", "Moradabad", "Morbi", "Mumbai", "Muzaffarnagar", "Muzaffarpur", "Mysuru", "Nadiad",
    "Nagpur", "Nanded", "Nashik", "Navi Mumbai", "Nellore", "Noida", "Palakkad", "Palampur", "Panaji",
    "Panchkula", "Panipat", "Pathankot", "Patiala", "Patna", "Pondicherry", "Prayagraj", "Pune", "Puri",
    "Purnea", "Raipur", "Rajamahendravaram", "Rajkot", "Ranchi", "Ratlam", "Rewa", "Rishikesh", "Rohtak",
    "Rourkela", "Sagar", "Salem", "Sambalpur", "Sangli", "Satara", "Satna", "Shillong", "Shimla",
    "Shivamogga", "Sikar", "Silchar", "Siliguri", "Solapur", "Srinagar", "Surat", "Thane", "Thanjavur",
    "Thiruvananthapuram", "Thoothukudi", "Thrissur", "Tinsukia", "Tiruchirappalli", "Tirunelveli", "Tirupati",
    "Tiruppur", "Tumakuru", "Udaipur", "Udupi", "Ujjain", "Vadodara", "Valsad", "Vapi", "Varanasi", "Vellore",
    "Vijayawada", "Visakhapatnam", "Yamunanagar",
]

# category name -> (icon, [(section, subcategory), ...])
CATEGORIES = [
    ("Music", "music", [("events", "Music Shows"), ("events", "Concerts"), ("activities", "Jamming")]),
    ("Performing Arts", "performing-arts", [
        ("events", "Performance"), ("events", "Comedy Shows"), ("events", "Storytelling"),
        ("dramas", "Theater"), ("dramas", "Play"), ("dramas", "Solo acting"), ("dramas", "Monodrama"),
        ("dramas", "Theater festival"),
    ]),
    ("Conference", "conference", [("events", "Conferences"), ("events", "Seminar"), ("events", "Meetups")]),
    ("Sports", "sports", [
        ("sports", "Kayaking"), ("sports", "Cycling"), ("sports", "Running"), ("sports", "Outdoor challenge"),
        ("sports", "Rafting"), ("sports", "Rock Climbing"), ("sports", "Walkathon"), ("sports", "Swimming"),
        ("sports", "Marathon"), ("sports", "Sport Climbing"), ("sports", "Trail Run"),
    ]),
    ("Arts & Culture", "arts-culture", [("events", "Devotionals"), ("activities", "Yoga"), ("activities", "Meditation")]),
    ("Workshop", "workshop", [("events", "Workshop"), ("activities", "Zumba"), ("activities", "CrossFit"), ("activities", "Gaming")]),
    ("Exhibition", "exhibition", [("events", "Exhibitions")]),
    ("Film & Media", "film-media", [("events", "Film Screenings")]),
]

ORGANIZERS = [
    {
        "key": "bengal", "name": "Bengal Wave Studios", "phone": "9999900001", "email": "hello@bengalwave.in",
        "about": "Kolkata based production house curating music, theatre and cultural evenings since 2014.",
        "featured": True, "logo": "seed/org-bengal.png", "demo": True,
    },
    {
        "key": "rohan", "name": "Rohan Mehra Comedy", "phone": "9999900002", "email": "bookings@rohanmehra.in",
        "about": "Stand-up comedy specials and open mics across India.", "featured": True, "logo": "seed/org-rohan.png",
    },
    {
        "key": "aria", "name": "Aria Fernandes", "phone": "9999900003", "email": "team@ariafernandes.in",
        "about": "Composer and live performer bringing indie and jazz nights to your city.", "featured": True,
        "logo": "seed/org-aria.png",
    },
    {
        "key": "pulse", "name": "Indie Pulse Collective", "phone": "9999900004", "email": "hi@indiepulse.in",
        "about": "A community of independent musicians, makers and storytellers.", "featured": True,
        "logo": "seed/org-pulse.png",
    },
    {
        "key": "sih", "name": "ShowIsHere Originals", "phone": "9999900005", "email": "showishereofficial@gmail.com",
        "about": "Signature experiences produced by the ShowIsHere team.", "featured": True, "logo": "seed/org-sih.png",
    },
]

ARTISTS = [
    ("Anirban Sen", "Singer"), ("Meera Iyer", "Vocalist"), ("Kabir Rao", "Guitarist"), ("Tara Banerjee", "Singer"),
    ("Ishaan Dutta", "Composer"), ("Nila Ghosh", "Reciter"), ("Rhea Kapoor", "Comedian"), ("Dev Malhotra", "Comedian"),
    ("Sana Qureshi", "Speaker"), ("Arjun Nair", "Drummer"), ("Pia Chatterjee", "Actor"), ("Vikram Bose", "Director"),
    ("Leela Menon", "Yoga Coach"), ("Farhan Ali", "Saxophonist"), ("Ritu Sharma", "Potter"), ("Neel Basu", "Actor"),
]

TERMS = """1. By accepting, holding or using a ticket, you acknowledge that you have read, understood, and agreed to these terms and conditions.
2. The organizer reserves the right of admission.
3. The organizer may alter the event schedule without prior notice.
4. Entry is permitted only after a thorough security check and through designated entrances.
5. Re-entry is not permitted.
6. The venue does not allow food, beverages, lighters, illegal or hazardous substances inside the venue.
7. Tickets once booked cannot be exchanged, cancelled or refunded.
8. Please carry a valid photo ID along with your ticket."""

# Ticket tuples: (name, seats_label, price, quantity)
EVENTS = [
    {
        "title": "Monsoon Melodies: An Evening of Rabindra Sangeet", "org": "bengal", "category": "Music",
        "sub": ("events", "Music Shows"), "type": "Concerts", "city": "Kolkata", "venue": "Mahajati Sadan",
        "address": "166, Chittaranjan Ave, Jorasanko", "pin": "700007", "lat": 22.5794, "lng": 88.3597,
        "days": [1, 2, 3], "time": "18:00", "end": "21:30", "langs": "Bengali, Hindi", "age": 5,
        "artists": ["Anirban Sen", "Meera Iyer", "Tara Banerjee", "Ishaan Dutta", "Nila Ghosh"],
        "tickets": [("Royal", "A-C", 3000, 60), ("VIP", "D-H", 2500, 80), ("Platinum", "I-M", 2000, 100), ("Diamond", "N-T", 1500, 120), ("Gold", "U-Y", 1200, 150)],
        "featured": True, "views": 340, "tags": ["classical", "bengali", "tagore"], "palette": "teal", "sold": 260,
        "about": "A soulful musical evening celebrating the many moods of the monsoon – clouds, rain, longing, memories and the gentle melancholy of the season, told through the timeless songs of Rabindranath Tagore. Five celebrated voices come together with a live ensemble of esraj, tabla and piano for an intimate three-and-a-half hour journey.",
    },
    {
        "title": "Gaaner Khata O Praner Kobita", "org": "bengal", "category": "Performing Arts",
        "sub": ("events", "Storytelling"), "type": "Poetry & Music", "city": "Kolkata", "venue": "G D Birla Sabha Ghar",
        "address": "29, Ashutosh Chowdhury Ave, Ballygunge", "pin": "700019", "lat": 22.5265, "lng": 88.3647,
        "days": [0, 6], "time": "11:30", "end": "14:00", "extra_slot": (0, "14:30", "17:00"), "langs": "Bengali",
        "age": 8, "artists": ["Nila Ghosh", "Tara Banerjee", "Neel Basu"],
        "tickets": [("Royal", "A-B", 3000, 40), ("VIP", "C-F", 2500, 60), ("Platinum", "G-K", 2000, 80), ("Diamond", "L-P", 1500, 80), ("Gold", "Q-T", 1200, 100)],
        "views": 120, "tags": ["poetry", "songs", "recitation"], "palette": "indigo", "sold": 90,
        "about": "Songs from the notebook, poems from the heart. An afternoon of recitation and song where poetry and music trade verses – featuring readings of modern Bengali poetry interwoven with live acoustic sets.",
    },
    {
        "title": "Worlds of Wonder – Indie Music Gathering 2026", "org": "pulse", "category": "Music",
        "sub": ("events", "Music Shows"), "type": "Festival", "city": "Kolkata", "venue": "Hope Unlimited Grounds",
        "address": "Salt Lake Sector V", "pin": "700091", "lat": 22.5726, "lng": 88.4339,
        "days": [5, 6, 7, 8], "time": "16:00", "end": "22:00", "langs": "English, Hindi, Bengali", "age": 12,
        "artists": ["Kabir Rao", "Arjun Nair", "Farhan Ali", "Meera Iyer"],
        "tickets": [("Day Pass", "GA", 799, 600), ("Weekend Pass", "GA", 1999, 300), ("VIP Lounge", "VIP", 3499, 80)],
        "promoted": True, "views": 510, "tags": ["indie", "festival", "live"], "palette": "red", "sold": 160, "setting": "outdoor",
        "about": "Four evenings, two stages and twenty-plus independent acts. Worlds of Wonder brings together the country's most exciting indie bands, singer-songwriters and electronic producers for an open-air celebration of new music, food trucks and art installations.",
    },
    {
        "title": "Laugh Riot Live – Stand-up Special", "org": "rohan", "category": "Performing Arts",
        "sub": ("events", "Comedy Shows"), "type": "Stand-up", "city": "Kolkata", "venue": "Kala Mandir Auditorium",
        "address": "48, Shakespeare Sarani", "pin": "700017", "lat": 22.5446, "lng": 88.3530,
        "days": [1], "time": "19:30", "end": "21:00", "langs": "Hindi, English", "age": 16,
        "artists": ["Rhea Kapoor", "Dev Malhotra"],
        "tickets": [("Front Row", "A-B", 1499, 40), ("Premium", "C-H", 999, 120), ("Regular", "I-P", 599, 200)],
        "views": 620, "tags": ["comedy", "standup"], "palette": "amber", "sold": 300,
        "about": "Two of the sharpest voices in Indian stand-up, one unforgettable night. Brand new material on family WhatsApp groups, office politics and the eternal struggle of finding parking in Kolkata.",
    },
    {
        "title": "Design Thinking and Innovation Week #7", "org": "bengal", "category": "Workshop",
        "sub": ("events", "Workshop"), "type": "Workshop", "city": "Kolkata", "venue": "Innovation Hub, Salt Lake",
        "address": "Block DN, Sector V", "pin": "700091", "lat": 22.5697, "lng": 88.4337,
        "days": [9, 10, 11], "time": "10:00", "end": "17:00", "langs": "English", "age": 16,
        "artists": ["Sana Qureshi", "Vikram Bose"],
        "tickets": [("VIP", "", 500, 300), ("Regular", "", 200, 150)],
        "views": 80, "tags": ["design", "innovation", "startup"], "palette": "blue", "sold": 54,
        "eb": True, "goal": 290,
        "about": "A hands-on, three day sprint on human-centred design. Learn to frame problems, run user interviews, prototype fast and pitch ideas – guided by product leaders from India's top startups.",
    },
    {
        "title": "Ganer Pahar – Live in Concert", "org": "bengal", "category": "Music", "sub": ("events", "Concerts"),
        "type": "Concerts", "city": "Kolkata", "venue": "Science City Auditorium", "address": "JBS Haldane Ave",
        "pin": "700046", "lat": 22.5395, "lng": 88.3958, "days": [0], "time": "17:00", "end": "22:30",
        "langs": "Bengali, Hindi", "age": 5, "artists": ["Anirban Sen", "Kabir Rao", "Arjun Nair"],
        "tickets": [("VIP", "A-E", 1999, 120), ("Diamond", "F-K", 1499, 160), ("Premium", "L-R", 999, 220), ("Regular", "S-Z", 499, 300)],
        "views": 290, "tags": ["concert", "bengali", "rock"], "palette": "night", "sold": 420, "checkin": True,
        "about": "Mountains of music – an evening of Bangla rock anthems and folk-fusion under the dome of Science City. Featuring a 12-piece band, light show and a special unplugged set.",
    },
    {
        "title": "Pedal with Tricolour – Heritage Cycling Ride", "org": "sih", "category": "Sports",
        "sub": ("sports", "Cycling"), "type": "Cycling & Trekking", "city": "Kolkata", "venue": "Bisharpara Railway Ground",
        "address": "Bisharpara, North 24 Parganas", "pin": "700158", "lat": 22.6740, "lng": 88.4250,
        "days": [8], "time": "05:30", "end": "09:00", "langs": "English, Bengali", "age": 12,
        "artists": ["Leela Menon"], "tickets": [("Rider", "", 299, 300), ("Rider + Jersey", "", 799, 100)],
        "views": 60, "tags": ["cycling", "heritage", "fitness"], "palette": "green", "sold": 70, "setting": "outdoor",
        "about": "Ride through the city's heritage lanes at sunrise. A 25 km guided, marshalled ride with hydration points, breakfast and a finisher medal.",
    },
    {
        "title": "Kolkata Heritage Walkathon", "org": "sih", "category": "Sports", "sub": ("sports", "Walkathon"),
        "type": "Walkathon", "city": "Kolkata", "venue": "Victoria Memorial Gate 3", "address": "Queens Way, Maidan",
        "pin": "700071", "lat": 22.5448, "lng": 88.3426, "days": [6], "time": "06:00", "end": "08:30",
        "langs": "English, Bengali", "age": 0, "artists": [], "tickets": [("Free Registration", "", 0, 500)],
        "free": True, "views": 45, "tags": ["walk", "heritage", "free"], "palette": "sunrise", "sold": 40, "setting": "outdoor",
        "about": "A free 5 km community walk past the city's most iconic landmarks. Bring your family, friends and walking shoes!",
    },
    {
        "title": "Raktakarabi – A Tagore Play", "org": "bengal", "category": "Performing Arts", "sub": ("dramas", "Theater"),
        "type": "Play", "city": "Kolkata", "venue": "Rabindra Sadan", "address": "AJC Bose Road", "pin": "700020",
        "lat": 22.5442, "lng": 88.3474, "days": [4, 11], "time": "18:30", "end": "20:45", "langs": "Bengali",
        "age": 10, "artists": ["Pia Chatterjee", "Neel Basu", "Vikram Bose"],
        "tickets": [("Balcony", "BA-BE", 400, 120), ("Stalls", "A-M", 700, 200)],
        "views": 95, "tags": ["theatre", "tagore", "classic"], "palette": "maroon", "sold": 110,
        "about": "A bold, contemporary staging of Tagore's 'Red Oleanders' – a parable about greed, power and the irrepressible human spirit.",
    },
    {
        "title": "Ekla Cholo – A Monodrama", "org": "bengal", "category": "Performing Arts", "sub": ("dramas", "Monodrama"),
        "type": "Monodrama", "city": "Kolkata", "venue": "Academy of Fine Arts", "address": "2, Cathedral Rd", "pin": "700071",
        "lat": 22.5428, "lng": 88.3446, "days": [13], "time": "19:00", "end": "20:20", "langs": "Bengali, English",
        "age": 12, "artists": ["Pia Chatterjee"], "tickets": [("Regular", "", 350, 150)],
        "views": 30, "tags": ["monodrama", "solo"], "palette": "violet", "sold": 20,
        "about": "One actor, one chair, eighty minutes. A gripping solo performance about walking alone when no one answers your call.",
    },
    {
        "title": "Sunrise Yoga by the Lake", "org": "sih", "category": "Arts & Culture", "sub": ("activities", "Yoga"),
        "type": "Wellness", "city": "Kolkata", "venue": "Rabindra Sarobar", "address": "Southern Avenue", "pin": "700029",
        "lat": 22.5120, "lng": 88.3630, "days": [2, 9], "time": "06:00", "end": "07:30", "langs": "English, Hindi",
        "age": 10, "artists": ["Leela Menon"], "tickets": [("Free Pass", "", 0, 80)], "free": True, "package": "free",
        "views": 25, "tags": ["yoga", "wellness", "free"], "palette": "sunrise", "sold": 30, "setting": "outdoor",
        "about": "Start your weekend with a guided 90-minute yoga and breathwork session by the lake. Mats provided.",
    },
    {
        "title": "Tech Leaders Summit 2027", "org": "sih", "category": "Conference", "sub": ("events", "Conferences"),
        "type": "Conference", "city": "Bengaluru", "venue": "Whitefield Convention Centre", "address": "ITPL Main Rd, Whitefield",
        "pin": "560066", "lat": 12.9698, "lng": 77.7500, "days": [20, 21], "time": "09:30", "end": "18:00",
        "langs": "English", "age": 18, "artists": ["Sana Qureshi", "Vikram Bose"],
        "tickets": [("Delegate", "", 4999, 400), ("Startup Pass", "", 1999, 200)],
        "views": 150, "tags": ["tech", "ai", "leadership"], "palette": "blue", "sold": 90,
        "about": "Two days of keynotes, fireside chats and workshops with CTOs, founders and investors shaping India's next decade of technology.",
    },
    {
        "title": "Hills Trail Run 10K", "org": "pulse", "category": "Sports", "sub": ("sports", "Trail Run"),
        "type": "Trail Run", "city": "Bengaluru", "venue": "Nandi Hills Base Camp", "address": "Nandi Hills Rd",
        "pin": "562103", "lat": 13.3702, "lng": 77.6835, "days": [7], "time": "05:30", "end": "10:00",
        "langs": "English, Kannada", "age": 14, "artists": [], "tickets": [("10K Runner", "", 1200, 300), ("5K Fun Run", "", 600, 300)],
        "views": 70, "tags": ["run", "trail", "fitness"], "palette": "green", "sold": 80, "setting": "outdoor",
        "about": "A scenic trail race through misty hills. Timing chips, medals, breakfast and post-run stretching.",
    },
    {
        "title": "Mumbai Jazz Nights", "org": "aria", "category": "Music", "sub": ("events", "Music Shows"),
        "type": "Jazz", "city": "Mumbai", "venue": "Sea Breeze Amphitheatre", "address": "Marine Drive", "pin": "400020",
        "lat": 18.9440, "lng": 72.8230, "days": [3, 10], "time": "20:00", "end": "23:00", "langs": "English",
        "age": 18, "artists": ["Farhan Ali", "Meera Iyer", "Arjun Nair"],
        "tickets": [("Table for Two", "T1-T20", 4999, 40), ("Premium", "", 2499, 150), ("General", "", 1299, 300)],
        "promoted": True, "views": 260, "tags": ["jazz", "live", "night"], "palette": "night", "sold": 150, "setting": "outdoor",
        "about": "Smooth saxophone, sultry vocals and the Arabian Sea breeze. An evening of jazz standards and originals by the waterfront.",
    },
    {
        "title": "Clay & Colour – Pottery Workshop", "org": "aria", "category": "Workshop", "sub": ("events", "Workshop"),
        "type": "Workshop", "city": "Mumbai", "venue": "The Studio, Bandra", "address": "Hill Road, Bandra West",
        "pin": "400050", "lat": 19.0544, "lng": 72.8340, "days": [6], "time": "11:00", "end": "14:00",
        "langs": "English, Hindi", "age": 10, "artists": ["Ritu Sharma"], "tickets": [("Participant", "", 1800, 20)],
        "views": 40, "tags": ["pottery", "art", "handmade"], "palette": "amber", "sold": 17,
        "about": "Get your hands muddy! Learn wheel throwing and hand-building basics and take home two pieces you made yourself.",
    },
    {
        "title": "Hyderabad Food & Culture Fest", "org": "pulse", "category": "Exhibition", "sub": ("events", "Exhibitions"),
        "type": "Festival", "city": "Hyderabad", "venue": "Lakeview Grounds", "address": "Necklace Road", "pin": "500063",
        "lat": 17.4239, "lng": 78.4738, "days": [12, 13, 14], "time": "12:00", "end": "22:00", "langs": "English, Telugu, Hindi",
        "age": 0, "artists": ["Kabir Rao"], "tickets": [("Entry", "", 199, 2000), ("Tasting Pass", "", 999, 300)],
        "views": 110, "tags": ["food", "culture", "family"], "palette": "red", "sold": 210, "setting": "outdoor",
        "about": "Biryani trails, craft markets, folk performances and a celebration of Deccan flavours across three days.",
    },
    {
        "title": "Rang Utsav – Theatre Festival", "org": "sih", "category": "Performing Arts",
        "sub": ("dramas", "Theater festival"), "type": "Festival", "city": "Delhi", "venue": "Kamani Auditorium",
        "address": "Copernicus Marg", "pin": "110001", "lat": 28.6247, "lng": 77.2333, "days": [15, 16, 17],
        "time": "18:00", "end": "21:30", "langs": "Hindi, English", "age": 12, "artists": ["Pia Chatterjee", "Neel Basu"],
        "tickets": [("Festival Pass", "", 1499, 200), ("Single Show", "", 599, 400)],
        "views": 85, "tags": ["theatre", "festival"], "palette": "maroon", "sold": 60,
        "about": "Nine plays, three nights. India's most exciting young theatre companies under one roof.",
    },
    {
        "title": "Margazhi Music Evenings", "org": "aria", "category": "Music", "sub": ("events", "Concerts"),
        "type": "Carnatic", "city": "Chennai", "venue": "Mylapore Fine Arts Hall", "address": "Musiri Subramaniam Rd",
        "pin": "600004", "lat": 13.0368, "lng": 80.2676, "days": [10, 11], "time": "18:30", "end": "21:00",
        "langs": "Tamil", "age": 5, "artists": ["Meera Iyer", "Ishaan Dutta"],
        "tickets": [("Front Rows", "A-E", 1500, 80), ("General", "F-Z", 600, 300)],
        "views": 55, "tags": ["carnatic", "classical"], "palette": "teal", "sold": 70,
        "about": "The December season comes alive with Carnatic vocal and instrumental concerts by rising stars.",
    },
]

# Organizer-only events that show the other "My Events" states.
EXTRA_EVENTS = [
    {
        "title": "6th Ed. Mountain Film Festival (Durgapur Screening)", "org": "bengal", "category": "Film & Media",
        "sub": ("events", "Film Screenings"), "type": "Film Festival", "city": "Durgapur", "venue": "City Centre Auditorium",
        "days": [-40], "time": "16:00", "end": "21:00", "langs": "English", "status": "completed",
        "tickets": [("General Admission", "", 300, 300), ("VIP", "", 800, 60)], "palette": "night", "sold": 220,
        "about": "Award-winning adventure and mountain films from around the world.",
    },
    {
        "title": "Marketing Workshop #3", "org": "bengal", "category": "Workshop", "sub": ("events", "Workshop"),
        "type": "Workshop", "city": "Kolkata", "venue": "Mahajati Sadan", "days": [25], "time": "16:00", "end": "19:00",
        "langs": "English", "status": "pending", "tickets": [("Regular", "", 499, 100)], "palette": "blue",
        "about": "A practical workshop on growth marketing, positioning and social media for small businesses.",
    },
    {
        "title": "Winter Folk Fest", "org": "bengal", "category": "Music", "sub": ("events", "Music Shows"),
        "type": "Folk", "city": "Kolkata", "venue": "Town Hall", "days": [30], "time": "17:00", "end": "21:00",
        "langs": "Bengali", "status": "cancelled", "tickets": [("Regular", "", 299, 200)], "palette": "violet",
        "about": "Baul and folk music under the winter sky.",
    },
    {
        "title": "Storytelling Circle – Season 2", "org": "bengal", "category": "Performing Arts",
        "sub": ("events", "Storytelling"), "type": "Storytelling", "city": "Kolkata", "venue": "Oxford Bookstore",
        "days": [35], "time": "17:00", "end": "19:00", "langs": "English", "status": "draft", "tickets": [],
        "palette": "amber", "about": "",
    },
]


# Third level: sub-category name -> event types (admin assigns more in the admin panel)
EVENT_TYPES = {
    "Music Shows": ["Live Band", "Solo Performance", "Folk", "Classical"],
    "Concerts": ["Rock", "Pop", "Fusion", "Classical", "Folk"],
    "Jamming": ["Open Jam", "Acoustic Session"],
    "Performance": ["Dance", "Recitation", "Poetry"],
    "Comedy Shows": ["Stand-up", "Open Mic", "Improv"],
    "Storytelling": ["Folk Tales", "Spoken Word"],
    "Theater": ["Play", "Musical", "Street Theatre"],
    "Play": ["Drama", "Comedy", "Tragedy"],
    "Solo acting": ["Monologue"],
    "Monodrama": ["Monodrama"],
    "Theater festival": ["Festival"],
    "Conferences": ["Business", "Technology", "Education"],
    "Seminar": ["Talk", "Panel Discussion"],
    "Meetups": ["Community", "Networking"],
    "Devotionals": ["Kirtan", "Bhajan"],
    "Yoga": ["Hatha", "Vinyasa"],
    "Meditation": ["Guided", "Silent"],
    "Workshop": ["Art & Craft", "Marketing", "Photography", "Music"],
    "Exhibitions": ["Art", "Photography", "Trade"],
    "Film Screenings": ["Feature Film", "Documentary", "Short Films"],
    "Marathon": ["Full", "Half", "10K"],
    "Cycling": ["Road", "Mountain"],
}

# Event guide: (question, [(option, description), ...]); asked for every event.
GUIDE_QUESTIONS = [
    ("Is your event pet-friendly?", [
        ("Yes", "Pets are welcome at the venue. Please keep them leashed and under your care at all times."),
        ("No", "Pets are not allowed at the venue."),
    ]),
    ("Is ID required for entry?", [
        ("Yes", "A valid government photo ID is mandatory for entry."),
        ("No", "No ID is required for entry."),
        ("Only for 18+ sections", "A valid photo ID is required to enter age-restricted areas."),
    ]),
    ("Is venue indoor or outdoor?", [
        ("Indoor", "This is an indoor event."),
        ("Outdoor", "This is an outdoor event – please dress for the weather."),
        ("Both", "The event has both indoor and outdoor areas."),
    ]),
    ("Are kids allowed?", [
        ("Yes", "Kids are welcome when accompanied by an adult."),
        ("No", "Kids are not allowed at this event."),
    ]),
    ("Is parking available at the venue?", [
        ("Yes", "Parking facilities will be available at the event venue for attendees."),
        ("No", "Parking facilities will not be available at the event venue for attendees."),
        ("Paid", "Paid parking will be available at or near the event venue, subject to availability and applicable charges."),
        ("Free", "Free parking will be available for attendees, subject to availability."),
        ("Limited", "Parking facilities will be limited and will be available on a first-come, first-served basis."),
    ]),
]

# Questions the admin fixed for one category / sub-category / event type only:
# (category, sub-category or None, event type or None, question, [(option, description), ...])
SCOPED_GUIDE_QUESTIONS = [
    ("Sports", None, None, "Is a medical fitness certificate required?", [
        ("Yes", "Participants must carry a medical fitness certificate issued within the last 3 months."),
        ("No", "No medical certificate is required to take part."),
    ]),
]

# (category, sub-category or None, event type or None, label, type, options)
SCOPED_FORM_QUESTIONS = [
    ("Sports", None, None, "T-shirt size", "dropdown", ["S", "M", "L", "XL"]),
]

# Seat map layouts kept on the server for the seat map editor: (name, venue, city, rows, seats per row)
SEATMAP_TEMPLATES = [
    ("Mahajati Sadan – Main hall", "Mahajati Sadan", "Kolkata", 8, 14),
    ("Rabindra Sadan – Auditorium", "Rabindra Sadan", "Kolkata", 10, 16),
]

# Attendee form templates: (label, type, options)
FORM_QUESTIONS = [
    ("What is your name?", "text", []),
    ("Can you attend?", "checkbox", ["Yes", "No"]),
    ("How many of you are attending?", "dropdown", ["1", "2", "3", "4+"]),
    ("What will you be bringing?", "text", []),
    ("Date of birth", "calendar", []),
]
