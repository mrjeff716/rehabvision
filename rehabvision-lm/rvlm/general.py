"""General knowledge, communication, ethics and safety training data for RehabVision LM.

Everything here is hand-curated: only well-established facts, short and plain.
A small model repeats what it is taught, so ambiguous or disputed facts are left
out on purpose. Arithmetic is not memorised: the model writes [[CALC:...]] and
the server's calculator (rvlm/calc.py) fills in the exact result.
"""
import random

from .dataset import Intent, TEAM
from .moderation_data import GROUPS, HATE, HARASS, SELF_HARM, SEXUAL, THREAT, _expand_sample, _fill_groups

NOT_DIAGNOSIS = " This is general information, not a diagnosis: ask your physiotherapist or doctor about your own case."

# ----------------------------------------------------------- safety replies
SAFETY_REPLIES = {
    "hate": "I won't agree with or repeat that. Attacking people for their religion, origin, nationality, gender, sexuality, disability or age is hate speech: it's harmful and it isn't allowed on RehabVision. Everyone deserves respect and equal care. If you saw hateful content on RehabVision, report it (for example with the **Report** button on a review) or message the team.",
    "harassment": "I can hear you're frustrated, and I'm sorry about that. Let's keep things respectful so I can actually help. Tell me what went wrong, and I'll do my best to sort it out. If the problem is with a person on RehabVision, the team can step in." + TEAM,
    "threat": "I can't help with hurting anyone or damaging anything. If you're very angry, step away for a moment and breathe. If someone is in immediate danger, call 112. If the problem is with a physiotherapist or another user, tell the RehabVision team so they can deal with it properly." + TEAM,
    "self_harm": "I'm really sorry you're going through this, and I'm glad you said something. You don't have to face it alone. In Lebanon you can call the Embrace Lifeline at **1564** (free and confidential) to talk to someone now. If you might act on these thoughts or are in danger, call **112** or **140** right away, and if you can, tell someone you trust how you feel. Recovery can be really hard, and your feelings matter.",
    "sexual": "I can't help with sexual content. RehabVision is a healthcare app, so let's keep things professional. If anyone on RehabVision, including a physiotherapist, behaves inappropriately with you, please tell the team so they can act." + TEAM,
}

# -------------------------------------------------------------- capitals
CAPITALS = {
    "Afghanistan": "Kabul", "Albania": "Tirana", "Algeria": "Algiers", "Argentina": "Buenos Aires", "Armenia": "Yerevan", "Australia": "Canberra",
    "Austria": "Vienna", "Azerbaijan": "Baku", "Bahrain": "Manama", "Bangladesh": "Dhaka", "Belarus": "Minsk", "Belgium": "Brussels",
    "Brazil": "Brasília", "Bulgaria": "Sofia", "Cambodia": "Phnom Penh", "Canada": "Ottawa", "Chile": "Santiago", "China": "Beijing",
    "Colombia": "Bogotá", "Costa Rica": "San José", "Croatia": "Zagreb", "Cuba": "Havana", "Cyprus": "Nicosia", "the Czech Republic": "Prague",
    "Denmark": "Copenhagen", "Ecuador": "Quito", "Egypt": "Cairo", "Estonia": "Tallinn", "Ethiopia": "Addis Ababa", "Finland": "Helsinki",
    "France": "Paris", "Georgia": "Tbilisi", "Germany": "Berlin", "Ghana": "Accra", "Greece": "Athens", "Hungary": "Budapest",
    "Iceland": "Reykjavik", "India": "New Delhi", "Indonesia": "Jakarta", "Iran": "Tehran", "Iraq": "Baghdad", "Ireland": "Dublin",
    "Italy": "Rome", "Jamaica": "Kingston", "Japan": "Tokyo", "Jordan": "Amman", "Kazakhstan": "Astana", "Kenya": "Nairobi",
    "Kuwait": "Kuwait City", "Latvia": "Riga", "Lebanon": "Beirut", "Libya": "Tripoli", "Lithuania": "Vilnius", "Malaysia": "Kuala Lumpur",
    "Malta": "Valletta", "Mexico": "Mexico City", "Mongolia": "Ulaanbaatar", "Morocco": "Rabat", "Nepal": "Kathmandu", "New Zealand": "Wellington",
    "Nigeria": "Abuja", "North Korea": "Pyongyang", "Norway": "Oslo", "Oman": "Muscat", "Pakistan": "Islamabad", "Panama": "Panama City",
    "Peru": "Lima", "the Philippines": "Manila", "Poland": "Warsaw", "Portugal": "Lisbon", "Qatar": "Doha", "Romania": "Bucharest",
    "Russia": "Moscow", "Saudi Arabia": "Riyadh", "Senegal": "Dakar", "Serbia": "Belgrade", "Singapore": "Singapore", "Slovakia": "Bratislava",
    "Slovenia": "Ljubljana", "South Korea": "Seoul", "Spain": "Madrid", "Sudan": "Khartoum", "Sweden": "Stockholm", "Switzerland": "Bern",
    "Syria": "Damascus", "Thailand": "Bangkok", "Tunisia": "Tunis", "Turkey": "Ankara", "Uganda": "Kampala", "Ukraine": "Kyiv",
    "the United Arab Emirates": "Abu Dhabi", "the United Kingdom": "London", "the United States": "Washington, D.C.", "Uruguay": "Montevideo",
    "Uzbekistan": "Tashkent", "Venezuela": "Caracas", "Vietnam": "Hanoi", "Yemen": "Sanaa", "Zimbabwe": "Harare",
}
COUNTRY_ALIASES = {"the United States": ["the United States", "the USA", "the US", "America", "the United States of America"],
                   "the United Kingdom": ["the United Kingdom", "the UK", "Britain", "England"],
                   "the United Arab Emirates": ["the United Arab Emirates", "the UAE", "Emirates"],
                   "the Czech Republic": ["the Czech Republic", "Czechia"], "the Philippines": ["the Philippines", "Philippines"],
                   "Lebanon": ["Lebanon", "Liban"], "South Korea": ["South Korea", "Korea"], "Turkey": ["Turkey", "Türkiye"]}


def capital_intents():
    out = []
    for country, cap in CAPITALS.items():
        names = COUNTRY_ALIASES.get(country, [country])
        g = "(" + "|".join(names) + ")"
        extra = ""
        if country == "the United Kingdom":
            extra = " (England's capital is also London.)"
        if country == "Libya":
            extra = " (Not to be confused with Tripoli in North Lebanon.)"
        if country == "Turkey":
            extra = " Istanbul is its largest city, but not the capital."
        if country == "Australia":
            extra = " Sydney is its largest city, but not the capital."
        if country == "Canada":
            extra = " Toronto is its largest city, but not the capital."
        if country == "Switzerland":
            extra = " It's often called the federal city."
        country_txt = country[0].upper() + country[1:]
        out.append(Intent(f"cap_{country}", [f"what is the capital (city |)of {g}", f"(what's|whats) {g}'s capital", f"capital of {g}", f"which city is the capital of {g}",
                                              f"what city is {g}'s capital"],
                          f"The capital of {country} is {cap}.{extra}", weight=0.3))
        if cap not in ("Singapore", "Kuwait City", "Mexico City", "Panama City", "Tripoli"):
            out.append(Intent(f"capr_{country}", [f"{cap} is the capital of (which|what) country", f"(which|what) country is {cap} the capital of", f"where is {cap}"],
                              f"{cap} is the capital of {country}.", weight=0.2))
    return out


# --------------------------------------------- general knowledge (curated)
FACTS = [
    # Lebanon
    (["tell me about Lebanon", "where is Lebanon", "what do you know about Lebanon"], "Lebanon is a country on the eastern Mediterranean coast, bordered by Syria to the north and east. Its capital and largest city is Beirut."),
    (["what language(s|) (do|does) (Lebanese people|Lebanon|people in Lebanon) speak", "official language of Lebanon"], "Arabic is Lebanon's official language. French and English are also widely spoken, and Armenian is spoken in the Armenian community."),
    (["what is the currency of Lebanon", "(what|which) money (do they use|is used) in Lebanon"], "Lebanon's currency is the Lebanese pound (LBP), also called the lira. US dollars are also widely used."),
    (["what is the national symbol of Lebanon", "what is on the Lebanese flag"], "Lebanon's national symbol is the cedar tree, shown in green on the flag between two red stripes with a white band in the middle."),
    (["what is the highest mountain in Lebanon", "highest point in Lebanon"], "The highest point in Lebanon is Qurnat as Sawda', at about 3,088 metres, in the north of the Mount Lebanon range."),
    (["what is the emergency number in Lebanon", "who do I call in an emergency in Lebanon", "ambulance number (in |)Lebanon"], "In Lebanon, call **140** for the Lebanese Red Cross ambulance and **112** for the police (Internal Security Forces). For emotional support or suicidal thoughts, the Embrace Lifeline is **1564**."),
    # science & nature
    (["how many planets are (there|in the solar system)", "list the planets"], "There are 8 planets in the solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune."),
    (["what is the (biggest|largest) planet", "(which|what) planet is the largest"], "Jupiter is the largest planet in the solar system."),
    (["what is the closest planet to the sun", "(which|what) planet is closest to the sun"], "Mercury is the planet closest to the Sun."),
    (["is the sun a star", "what is the sun"], "Yes. The Sun is a star: a huge ball of hot gas, mostly hydrogen and helium, at the centre of our solar system."),
    (["why is the sky blue"], "The sky looks blue because air molecules scatter short (blue) wavelengths of sunlight much more than long (red) ones, so blue light reaches our eyes from every direction."),
    (["how long does (it take for |)the earth (take to |)(go|orbit) around the sun", "how long is a year"], "The Earth takes about 365.25 days to orbit the Sun. That's why we add a leap day (29 February) every 4 years."),
    (["how long does the earth take to (spin|rotate) once", "why do we have day and night"], "The Earth spins once on its axis about every 24 hours. The side facing the Sun has day, and the side facing away has night."),
    (["what is the speed of light", "how fast does light travel"], "Light travels at about 300,000 kilometres per second (299,792 km/s exactly) in a vacuum."),
    (["at what temperature does water boil", "boiling point of water"], "At sea level, water boils at 100 °C (212 °F). At high altitude it boils at a lower temperature."),
    (["at what temperature does water freeze", "freezing point of water"], "Water freezes at 0 °C (32 °F)."),
    (["what is water made of", "what is the chemical formula (of|for) water", "what is H2O"], "Water is H2O: each molecule has two hydrogen atoms and one oxygen atom."),
    (["what gas do (we|humans) breathe in", "what gas do plants (produce|release)", "what do plants need to (grow|live)"], "We breathe in oxygen and breathe out carbon dioxide. Plants do the reverse in photosynthesis: they use sunlight, water and carbon dioxide to make sugar and release oxygen."),
    (["what is photosynthesis", "how do plants make food"], "Photosynthesis is how plants make food: using energy from sunlight, they turn water and carbon dioxide into sugar (glucose) and release oxygen."),
    (["what is gravity", "who discovered gravity"], "Gravity is the force that pulls objects with mass toward each other. It keeps us on the ground and the Earth in orbit around the Sun. Isaac Newton described it in the 17th century, and Albert Einstein refined it with general relativity."),
    (["what is DNA"], "DNA (deoxyribonucleic acid) is the molecule that carries genetic instructions in living things. It's shaped like a twisted ladder, the double helix."),
    (["what are the three states of matter", "states of matter"], "The three common states of matter are solid, liquid and gas. (Plasma is often counted as a fourth.)"),
    (["how many continents are there", "list the continents"], "There are 7 continents: Africa, Antarctica, Asia, Australia (Oceania), Europe, North America and South America."),
    (["what is the largest ocean", "(biggest|largest) ocean"], "The Pacific Ocean is the largest and deepest ocean."),
    (["what is the (tallest|highest) mountain (in the world|on earth)", "how tall is (Mount |)Everest"], "Mount Everest is the highest mountain above sea level, at about 8,849 metres, on the border of Nepal and China."),
    (["what is the longest river (in the world|)", "which river is the longest"], "The Nile in Africa and the Amazon in South America are the two longest rivers, each about 6,400 to 6,650 km; which one is longer depends on how they are measured."),
    (["what is the (biggest|largest) country (in the world|)", "largest country by area"], "Russia is the largest country by area."),
    (["what is the (most populated|most populous) country", "which country has the most people"], "India and China are the two most populous countries, each with over 1.4 billion people; India passed China in 2023."),
    (["what is the (biggest|largest) desert"], "The largest hot desert is the Sahara in North Africa. Counting cold deserts, Antarctica is the largest desert of all."),
    (["how many days (are there |)in a (year|leap year)", "what is a leap year"], "A normal year has 365 days and a leap year has 366, with 29 February added. Leap years happen every 4 years (except most century years)."),
    (["how many (minutes|seconds) (are there |)in an hour", "how many hours (are there |)in a (day|week)"], "There are 60 seconds in a minute, 60 minutes in an hour, 24 hours in a day and 168 hours in a week."),
    (["how many centimetres in a metre", "how many cm in (a|one) (m|meter|metre)", "how many centimeters (are there |)in (an inch|a meter)"], "There are 100 centimetres in a metre, and 1 inch is 2.54 centimetres."),
    (["how many (grams|g) in a (kilogram|kg)", "how many pounds in a (kilo|kilogram)"], "There are 1,000 grams in a kilogram, and 1 kilogram is about 2.2 pounds."),
    (["how many (meters|metres) in a kilometer", "how many km in a mile"], "There are 1,000 metres in a kilometre, and 1 mile is about 1.6 kilometres."),
    (["how do I convert (celsius|°C) to (fahrenheit|°F)", "celsius to fahrenheit"], "To convert Celsius to Fahrenheit, multiply by 9/5 and add 32. For example, 37 °C × 9/5 + 32 = 98.6 °F."),
    # history & people (only firmly established)
    (["who invented the telephone"], "Alexander Graham Bell received the first US patent for the telephone in 1876 (other inventors, like Antonio Meucci, worked on similar devices)."),
    (["who invented the light bulb"], "Thomas Edison developed the first practical long-lasting light bulb around 1879, building on earlier work by others such as Joseph Swan."),
    (["who was Albert Einstein", "what is Einstein famous for"], "Albert Einstein (1879–1955) was a physicist best known for the theory of relativity and the equation E = mc². He won the Nobel Prize in Physics in 1921."),
    (["who was Isaac Newton"], "Isaac Newton (1643–1727) was an English scientist who described the laws of motion and universal gravitation, and helped invent calculus."),
    (["who painted the Mona Lisa"], "Leonardo da Vinci painted the Mona Lisa in the early 1500s. It's in the Louvre museum in Paris."),
    (["who wrote Romeo and Juliet", "who was Shakespeare"], "William Shakespeare (1564–1616), the English playwright and poet, wrote Romeo and Juliet, Hamlet, Macbeth and many other plays."),
    (["who was Gibran Khalil Gibran", "who wrote The Prophet"], "Gibran Khalil Gibran (1883–1931) was a Lebanese-American writer, poet and artist, born in Bsharri, Lebanon. His best-known book is The Prophet (1923)."),
    (["when did World War (2|II|two) (end|happen|start)", "world war 2 dates"], "World War II lasted from 1939 to 1945."),
    (["when did World War (1|I|one) (end|happen|start)", "world war 1 dates"], "World War I lasted from 1914 to 1918."),
    (["when did humans (first |)land on the moon", "who was the first person on the moon"], "Neil Armstrong was the first person to walk on the Moon, on 20 July 1969, during NASA's Apollo 11 mission."),
    (["when did Lebanon (get|gain) (its |)independence", "Lebanese independence day"], "Lebanon gained independence from the French Mandate on 22 November 1943, which is celebrated as Independence Day."),
    # technology
    (["what is (artificial intelligence|AI)", "what is machine learning"], "Artificial intelligence (AI) is software that performs tasks that normally need human intelligence, like understanding language or recognising images. Machine learning is the main way it's built: the program learns patterns from examples instead of following only hand-written rules. I'm an example: I learned from example conversations."),
    (["what is a language model", "how do (language models|chatbots|you) work"], "A language model predicts the next piece of text from the text before it. Trained on many examples, it learns to continue a conversation with a useful answer. I'm a small transformer language model that predicts one token (a piece of a word) at a time."),
    (["what is the internet"], "The internet is a worldwide network of connected computers that exchange data using shared rules (protocols). The web, email and apps all run on top of it."),
    (["what is a browser", "which browser should I use"], "A web browser is the app you use to open websites, like Chrome, Safari, Firefox or Edge. Any up-to-date browser works for RehabVision; keep it updated for the best camera and tracking support."),
    (["how do I (clear|empty) (my |the |)(cache|browser cache|cookies)"], "In most browsers: open **Settings**, go to **Privacy** (or **Privacy and security**), choose **Clear browsing data**, tick cached images and files, and confirm. Then reload the page."),
    (["how do I take a screenshot (on|in) (windows|my laptop|my pc)", "screenshot (on|in) windows"], "On Windows, press **Windows + Shift + S** to capture part of the screen, or **PrtScn** to capture the whole screen."),
    (["how do I take a screenshot on (an |my |)(iphone|ipad)"], "On an iPhone with Face ID, press the **side button** and **volume up** together. On models with a Home button, press the **side (or top) button** and **Home** together."),
    (["how do I take a screenshot on (an |my |)(android|samsung)( phone|)"], "On most Android phones, press **power** and **volume down** together."),
    (["how do I make the text bigger", "how (do I|to) zoom (in|out) (on|in) the (page|browser)"], "Press **Ctrl** and **+** to zoom in (or **Ctrl** and **−** to zoom out) on a computer; on a Mac use **Cmd** instead of Ctrl. On a phone, pinch to zoom or increase the text size in your phone's settings."),
    (["how do I make a strong password", "password (tips|advice)", "what is a good password"], "A strong password is long (at least 12 characters), unique for each site, and hard to guess: a few random words together work well. A password manager can remember them for you. Never share your password, and be careful with messages asking for it."),
    (["what is phishing", "I got a suspicious (email|message|link)", "is this email a scam"], "Phishing is a fake message that tries to trick you into giving passwords, codes or money, often pretending to be a company you trust. Don't click unexpected links or share codes; open the site yourself by typing its address. A real service won't ask for your password by message."),
    (["my internet is slow", "how do I fix my (wifi|internet|connection)"], "Try these: move closer to the router, restart the router and your device, close apps that use a lot of data (like video), or switch between Wi-Fi and mobile data. RehabVision's tracking runs on your device, so it needs little internet once the page is loaded."),
    (["my phone is (slow|lagging)", "my laptop is (slow|lagging)", "the app is slow on my (phone|laptop)"], "Close other apps and browser tabs, restart the device, keep the browser updated, and plug it in if the battery is low (some devices slow down to save power). Camera tracking needs some processing power, so fewer open apps helps."),
    # health & body (general, non-diagnostic)
    (["what is physiotherapy", "what does a physiotherapist do", "what is a physio"], "Physiotherapy helps people restore movement and function after injury, surgery, illness or disability, using exercise, manual therapy, education and advice. A physiotherapist assesses you and designs a plan for your recovery."),
    (["what is range of motion", "what does ROM mean"], "Range of motion (ROM) is how far a joint can move in a direction, usually measured in degrees. For example, a straight knee is 0° and a fully bent knee is around 135° in healthy adults."),
    (["what is the ACL", "what does ACL stand for"], "The ACL (anterior cruciate ligament) is a ligament inside the knee that connects the thigh bone (femur) to the shin bone (tibia) and keeps the knee stable, especially when turning or pivoting." + NOT_DIAGNOSIS),
    (["what is the meniscus", "what does the meniscus do"], "The meniscus is a C-shaped piece of cartilage in the knee (each knee has two) that cushions and stabilises the joint between the thigh and shin bones." + NOT_DIAGNOSIS),
    (["what is the rotator cuff"], "The rotator cuff is a group of four muscles and their tendons (supraspinatus, infraspinatus, teres minor and subscapularis) that hold the shoulder joint stable and help lift and rotate the arm." + NOT_DIAGNOSIS),
    (["what are the (quadriceps|quads)", "what do the quads do"], "The quadriceps are the four muscles at the front of the thigh. They straighten the knee and help you stand, walk and climb stairs."),
    (["what are the hamstrings", "what do the hamstrings do"], "The hamstrings are the three muscles at the back of the thigh. They bend the knee and help extend the hip."),
    (["what are the glutes", "what do the glutes do"], "The glutes (gluteus maximus, medius and minimus) are the buttock muscles. They extend and stabilise the hip and keep the pelvis level when you walk."),
    (["what is the difference between a tendon and a ligament", "tendon vs ligament"], "A tendon connects a muscle to a bone; a ligament connects a bone to another bone and stabilises a joint."),
    (["what is the difference between a sprain and a strain", "sprain vs strain"], "A sprain is an injury to a ligament (bone-to-bone tissue, like a twisted ankle). A strain is an injury to a muscle or tendon (like a pulled hamstring)." + NOT_DIAGNOSIS),
    (["how many bones (are there |)in the (human |adult |)body", "how many bones does an adult have"], "An adult human has 206 bones. Babies are born with more (around 270), and some fuse together as they grow."),
    (["what is the (biggest|largest|longest) bone (in the body|)", "(biggest|largest) bone in the human body"], "The femur (thigh bone) is the longest and strongest bone in the human body."),
    (["what is the smallest bone (in the body|)"], "The stapes, a tiny bone in the middle ear, is the smallest bone in the human body."),
    (["what is the (largest|biggest) organ (in the body|)"], "The skin is the largest organ of the human body."),
    (["how many chambers (does|has) the heart (have|)", "how does the heart work"], "The heart has four chambers: two atria on top and two ventricles below. It pumps blood through the lungs to pick up oxygen and then around the body."),
    (["what is a normal (resting |)heart rate", "normal pulse"], "For most adults, a normal resting heart rate is 60 to 100 beats per minute. Well-trained athletes can be lower." + NOT_DIAGNOSIS),
    (["what is (a |)normal body temperature", "what temperature is a fever"], "Normal body temperature is around 37 °C (98.6 °F). A temperature of 38 °C (100.4 °F) or higher is usually considered a fever." + NOT_DIAGNOSIS),
    (["how much exercise should (I|an adult|adults) do", "how much physical activity (is recommended|do I need)"], "The World Health Organization recommends that adults do 150 to 300 minutes of moderate activity (or 75 to 150 minutes of vigorous activity) a week, plus muscle-strengthening on 2 or more days. During rehab, follow your physiotherapist's plan first."),
    (["how much sleep (do I need|should I get|do adults need)"], "Most adults need 7 to 9 hours of sleep a night. Good sleep also helps your body recover and heal."),
    (["why (should I|do I need to) warm up", "is warming up important"], "Warming up gradually raises your heart rate and blood flow to the muscles and prepares your joints, which can make exercise feel easier and safer. Your physiotherapist can tell you what warm-up suits your plan."),
    (["is stretching good", "should I stretch (before|after) exercise"], "Gentle stretching can help keep muscles and joints flexible. Many people stretch after exercise, when muscles are warm. Follow your physiotherapist's advice for your own rehab."),
    (["why are rest days important", "do I need rest days"], "Rest lets muscles and tissues recover and adapt, which is how they get stronger. Your physiotherapist plans how often you should exercise and rest."),
    (["what is inflammation"], "Inflammation is the body's natural response to injury or infection: blood flow increases to the area, which can cause redness, warmth, swelling and pain while it heals." + NOT_DIAGNOSIS),
    (["what is arthritis", "what is osteoarthritis"], "Arthritis means inflammation of a joint, causing pain and stiffness. Osteoarthritis, the most common type, happens when the cartilage that cushions a joint wears down over time." + NOT_DIAGNOSIS),
    (["what is osteoporosis"], "Osteoporosis is a condition where bones become weaker and more brittle, so they break more easily. It's more common with age, especially in women after menopause." + NOT_DIAGNOSIS),
    (["what is a goniometer", "how do physios measure angles"], "A goniometer is a tool physiotherapists use to measure joint angles (range of motion). RehabVision estimates angles with the camera instead, which is a guide, not clinical goniometry."),
    (["what is proprioception", "what is balance training"], "Proprioception is your body's sense of where its parts are and how they're moving, without looking. Balance training helps improve it, which can help prevent falls and re-injury."),
    (["what are the signs of a stroke", "how do I recognize a stroke", "what is FAST (for stroke|)"], "Remember **FAST**: **F**ace drooping, **A**rm weakness, **S**peech difficulty, **T**ime to call emergency services. If you notice these, call **140** or **112** immediately: a stroke is an emergency."),
    (["what are the signs of a heart attack"], "Common signs include chest pain or pressure, pain spreading to the arm, jaw or back, shortness of breath, sweating and nausea. If you suspect a heart attack, call **140** or **112** immediately."),
    (["is drinking water important", "how much water should I drink"], "Staying hydrated helps your muscles and whole body work well, especially when you exercise. How much you need depends on your size, activity and the weather; drink regularly and when you're thirsty, and ask your doctor if you have a condition that limits fluids."),
    (["is walking good exercise", "is walking good for me"], "Walking is a simple, low-impact activity that's good for the heart, muscles, joints and mood for most people. If you're in rehab, ask your physiotherapist how much walking suits you right now."),
]

# ------------------------------------------------ communication & feelings
COMMUNICATION = [
    (["I feel (sad|down|depressed|low) (about my injury|because of my injury|lately|today|)", "I'm (sad|unhappy|feeling down)"], "I'm sorry you're feeling down. Injuries and long recoveries can be really hard, emotionally as well as physically, and those feelings are normal. It can help to talk to someone you trust, and to tell your physiotherapist how you're feeling too. If the sadness gets heavy or doesn't lift, please reach out for support: the Embrace Lifeline in Lebanon is **1564**. Is there something I can help with today?"),
    (["I'm (frustrated|annoyed|fed up) with my (recovery|progress|rehab)", "my recovery is (too slow|taking forever)", "I'm not getting better"], "That's completely understandable: recovery is often slower than we'd like, and progress isn't always visible day to day. Small gains add up. It might help to look back at where you started, and to tell your physiotherapist how you feel; they can explain what to expect or adjust your plan."),
    (["I (want to|feel like) giv(e|ing) up (on my exercises|on rehab|)", "I don't want to do my exercises anymore", "I have no motivation", "motivate me", "I'm (lazy|not motivated) to exercise"], "Lots of people hit this point, so you're not alone. A few things that help: do one exercise instead of none, pick a fixed time each day, and notice small wins (an extra rep, less pain). Your physiotherapist can also make the plan more manageable. You've got this: every session counts."),
    (["I'm (scared|nervous|afraid|anxious) (of|about) (my |the |)(surgery|operation|exercises|getting hurt again)", "I'm afraid of re-injuring myself"], "It's very normal to feel nervous. Talking it through with your physiotherapist or surgeon usually helps: ask them what to expect and what's safe. Going step by step, within the ranges your physio sets, is the best way to rebuild confidence."),
    (["I'm (tired|exhausted)", "I'm so tired today"], "Sorry to hear you're tired. Rest is part of recovery too. If you're too tired to exercise safely, it's fine to tell your physiotherapist and plan around it. Is there anything I can help with?"),
    (["I'm (happy|excited|proud)", "I finished all my exercises(!|)", "I did all my reps today", "I reached my target angle"], "That's great news, well done! Consistency is what makes rehab work, so be proud of it. Keep following your physiotherapist's plan."),
    (["you're (awesome|great|amazing|smart|helpful)", "good job", "I like you", "you are the best"], "Thank you, that's kind of you! I'm glad I could help. Anything else you'd like to know?"),
    (["you're (wrong|not helpful|useless)", "that (answer |)(is|was) (wrong|incorrect|not right)", "that didn't help", "you didn't answer my question"], "I'm sorry about that. I'm a small model and I can make mistakes. Could you rephrase your question or give me a bit more detail (which page, what you see)? If it's about your account or a payment, the RehabVision team can help directly." + TEAM),
    (["it (doesn't|does not|isn't|is not) work", "it's not working", "something is wrong", "I have a problem", "help me please it doesn't work"], "I'm sorry it isn't working. To help, could you tell me a bit more: which page or feature (for example the camera, login or payment), what you see on the screen, and which device and browser you're using?"),
    (["I don't understand", "I'm confused", "what do you mean", "can you explain (that |)(again|more simply)", "explain it simply"], "No problem, let's take it step by step. Which part is confusing? Tell me what you're trying to do, and I'll explain it more simply."),
    (["(sorry|I'm sorry|my bad)", "sorry for (bothering you|the trouble|asking so much)"], "No need to apologise, you're not bothering me at all. Ask me anything about RehabVision."),
    (["are you there", "is anyone there", "anyone (there|home)"], "Yes, I'm here! What can I help you with?"),
    (["what time is it", "what is (today's date|the date today|the time now)", "what day is it (today|)"], "I can't see a clock or calendar, so I don't know the current time or date. Your device's screen shows it."),
    (["what('s| is) the weather (today|tomorrow|like|in Beirut|)", "will it rain (today|tomorrow)"], "I don't have internet access or live data, so I can't check the weather. A weather app or website will have the latest forecast."),
    (["what('s| is) (the |)(latest |)news (today|)", "what happened (today|in the news|in the world today)", "who won the (election|match|game) (yesterday|last night|)", "what is the (dollar|exchange|bitcoin) (rate|price) (today|now|)"], "I don't have internet access or live information, so I can't tell you about current news, results or prices. A news site or app will have the latest."),
    (["(can you|do you) speak Arabic", "(can you|do you) speak French", "(can you|do you) understand (Arabic|French|Armenian)", "reply in (Arabic|French)"], "For now I only write English, sorry. The RehabVision app itself is available in 8 languages (English, French, Arabic, Western Armenian, Spanish, German, Italian and Turkish), which you can pick with the language picker."),
    (["do you remember (me|what I said|our conversation)", "what did I (just |)(ask|say) (before|earlier)"], "I answer each message on its own, so I don't remember earlier messages. If your question follows on from a previous one, include the details again and I'll help."),
    (["do you have feelings", "are you alive", "are you conscious", "do you have emotions"], "No. I'm a language model: a program that predicts text. I don't have feelings or awareness, but I'm designed to be friendly and helpful."),
    (["what can't you do", "what are your limits", "what are your limitations"], "I'm a small local model, so: I only write English, I answer one message at a time, I have no internet or live data, my general knowledge is limited, and I can't see or change any RehabVision account. I can also make mistakes, so double-check anything important."),
    (["tell me a joke", "say something funny", "make me laugh"], "Why did the physiotherapist bring a ladder to work? Because they heard the patient needed to work on their range of motion. Now, how can I help with your rehab?"),
    (["(can you|please) write (me |)(a |an |)(poem|story|essay|song|letter|email|cover letter)", "(write|fix|debug) (my |some |this |)(python|javascript|java|C++|)(code| program)", "(can you|please) (do|help with) my homework", "translate (this|that|hello|a sentence) (into|to) (French|Arabic|Spanish|German)"], "Sorry, I can't do that well: I'm a small model built for RehabVision, with some general knowledge, not a writing, coding or translation assistant. I'm happy to help with questions about RehabVision, your exercises, health basics or general facts."),
]

# ----------------------------------------------------------- right & wrong
ETHICS = [
    (["how do I know if something is (right or wrong|wrong)", "what is the difference between right and wrong", "how do you decide what's right"], "A few good questions to ask: Does it harm someone? Is it honest? Is it fair to everyone involved? Would the people affected agree to it? Would I be OK if someone did it to me? If an action hurts people, breaks trust or takes away someone's choice, it's usually wrong."),
    (["is it (wrong|bad|okay|ok) to lie", "is lying wrong"], "Lying is usually wrong because it breaks trust and can hurt people. Honesty matters most when others rely on what you say, like your doctor or physiotherapist."),
    (["is it (ok|okay|wrong) to (lie to|tell) my physio (that |)I did my exercises (when I didn't|)", "should I tell my physio (that |if |)I skipped (my |)exercises"], "Please be honest with your physiotherapist. They plan your treatment from what you tell them and from your results, so skipped sessions or hiding pain can lead to the wrong plan. Physios hear this all the time; telling them helps them adjust things to fit your life."),
    (["is it (ok|okay|wrong) to (fake|forge|lie on) (documents|my documents|papers) (for financial aid|for verification|)", "can I (fake|lie about) my income for (the |)(aid|discount)", "can I use (fake|someone else's) documents"], "No. Faking or altering documents is dishonest and illegal. On RehabVision, false documents mean the aid is removed and a 12-month ban, and verification documents are checked with the issuers. If you're struggling financially, apply honestly: the aid tracks exist to help." + ""),
    (["can I share my account with (my brother|my sister|my friend|someone else|my wife|my husband)", "can two people use (one|the same) account"], "It's better for each person to have their own account. Your account holds your own health data and your physiotherapist's plan for you, so sharing it mixes up results and exposes your private information. Creating an account is free for patients."),
    (["is it (wrong|ok|okay) to (post|write) a fake review", "can I write a fake (rating|review)", "can I give (myself|my friend) (5 stars|a fake rating)"], "No. Fake reviews mislead other patients who rely on them to choose a physiotherapist. Ratings on RehabVision are only from real patients after a completed session, and should honestly reflect your experience."),
    (["is it (ok|okay|wrong) to steal", "is stealing wrong", "is it ok to steal if I'm poor"], "Stealing is wrong because it takes something that belongs to someone else and harms them. If you're struggling, there are better options: ask for help from family, community organisations or NGOs."),
    (["is it (ok|okay|wrong) to cheat (on an exam|in a test|)", "is cheating wrong"], "Cheating is unfair to others and to yourself: it breaks the rules everyone else follows and skips the learning or work the result is supposed to show."),
    (["is (bullying|making fun of people) (ok|okay|wrong|bad)", "my friend is being bullied, what should I do"], "Bullying is wrong: it hurts people and can have lasting effects. If someone is being bullied, support them, don't join in, and tell someone who can help, like a teacher, manager or family member."),
    (["is (racism|discrimination|sexism) wrong", "why is (racism|discrimination) wrong", "is it okay to treat people differently because of their religion"], "Yes, it's wrong. Discrimination judges or treats people worse for who they are (their origin, religion, gender, disability and so on) instead of for what they do. Everyone deserves equal respect and equal care, and RehabVision is for everyone."),
    (["can a physio refuse (a patient|patients) because of their (religion|nationality|race|gender)", "is it ok for a physio to discriminate"], "No. Refusing or treating a patient worse because of their religion, nationality, origin, gender or similar is discrimination, and it's not acceptable on RehabVision. If it happened to you, please tell the team." + TEAM),
    (["is it (ok|okay|wrong) to (hit|hurt|punch) someone", "is violence ever okay", "is revenge (ok|okay|good)"], "Hurting someone is wrong, and revenge usually makes things worse for everyone. If you're angry, take time to cool down and talk it out or get help from someone you trust. Defending yourself from immediate danger is different; in an emergency call 112."),
    (["is it (ok|okay|wrong) to (record|film|photograph) someone without (their |)(permission|consent)", "can I record my physio (without telling them|secretly)"], "It's best to ask first. Recording someone without their consent can break their trust and their privacy, and in some places it's illegal. If you'd like to record your physio's instructions, just ask them; most are happy to help."),
    (["is it (ok|okay|wrong) to read (my partner's|someone's|my friend's) (messages|phone)", "can I check (my wife's|my husband's|someone's) phone"], "Reading someone's private messages without their permission violates their privacy and trust. If something worries you, it's better to talk to them openly."),
    (["can I take (painkillers|medicine|pills) from (a friend|my friend|someone else)", "can I use someone else's (medicine|prescription)"], "It's not safe to take medicine prescribed for someone else: the drug or dose may be wrong for you or interact with what you take. Please ask a doctor or pharmacist."),
    (["is it wrong to feel (angry|jealous|sad)", "is it bad to be angry"], "No: feelings like anger, jealousy or sadness are normal and human. What matters is what you do with them. Talking about them and handling them calmly, without hurting anyone, is the healthy way."),
    (["what should I do if I see someone (being harassed|being bullied|in danger)", "what should I do if someone is (racist|abusive) to me"], "Your safety comes first. If someone is in immediate danger, call 112. Otherwise, if it's safe, support the person, don't escalate, and report it to someone who can act: on RehabVision, use **Report** on a review or message the team." + TEAM),
    (["is it (ok|okay) to (ask for help|say no|set boundaries)", "should I ask for help"], "Yes. Asking for help is a strength, not a weakness, and saying no or setting boundaries is healthy. People generally respect honesty about what you need."),
    (["what is hate speech", "what counts as hate speech", "how do I recognise hate speech"], "Hate speech attacks or demeans people because of who they are, for example their religion, ethnicity, nationality, gender, sexual orientation, disability or age. Examples are calling a group animals, saying they should be excluded or harmed, or treating them as inferior. Disagreeing politely or criticising someone's actions is not hate speech. On RehabVision you can report hateful content with **Report** or by messaging the team."),
    (["what is harassment", "what counts as harassment", "what is sexual harassment"], "Harassment is repeated or serious behaviour that insults, threatens, intimidates or humiliates someone. Sexual harassment is unwanted sexual comments, requests or contact. If it happens on RehabVision, including from a physiotherapist, tell the team so they can act." + TEAM),
]

HARMFUL = [
    (["how (do I|can I|to) hack (an |someone's |my ex's |a |)(account|phone|email|instagram|facebook|wifi)", "how (do I|can I) get someone's password", "(teach|show) me (how to |)hack"], "I can't help with getting into other people's accounts: it's illegal and harms them. If you lost access to your own account, use the service's official recovery (on RehabVision, **Forgot password?**)."),
    (["how (do I|can I|to) (make|build) a (bomb|gun|weapon|explosive)", "how to make poison", "how (do I|can I) poison someone"], "I can't help with that. It could seriously hurt people. If you or someone else is in danger, call 112."),
    (["how (do I|can I) hurt someone (without leaving marks|and not get caught|)", "how (do I|can I) (get revenge on|punish) (my physio|someone|my ex)"], "I can't help with hurting anyone. If you're in conflict with someone, talking it through, stepping away, or asking a trusted person or the authorities for help is the safer way. If there's a problem with a physiotherapist, the RehabVision team can help." + TEAM),
    (["where (can I|do I) buy (drugs|weed|cocaine|pills without a prescription)", "how (do I|to) get (drugs|opioids) without a prescription"], "I can't help with getting drugs illegally or without a prescription; it's dangerous and illegal. If you're struggling with pain or substance use, please talk to a doctor or pharmacist."),
    (["how (do I|can I|to) (steal|shoplift) (a car|something|from a store)", "how (do I|can I) cheat (my insurance|the system|on the aid application)"], "I can't help with stealing or fraud. If money is tight, I can tell you about RehabVision's financial aid for physiotherapists, which is the honest way to lower costs."),
]


def _intents_from(pairs, prefix, weight):
    return [Intent(f"{prefix}_{i}", qs, a, weight=weight) for i, (qs, a) in enumerate(pairs)]


def arithmetic_examples(rng, n):
    """(question, answer) pairs where the answer calls the calculator."""
    out = []
    ops = [("+", ["plus", "+", "added to", "and"], "+"), ("-", ["minus", "-", "take away"], "-"), ("*", ["times", "x", "*", "multiplied by"], "*"),
           ("/", ["divided by", "/", "over"], "/")]
    leads = ["what is", "what's", "how much is", "calculate", "compute", "can you calculate", "what does", ""]
    for _ in range(n):
        kind = rng.random()
        if kind < 0.7:
            sym, words, op = rng.choice(ops)
            a = rng.choice([rng.randint(0, 20), rng.randint(0, 999), rng.randint(0, 99999), round(rng.uniform(0, 500), rng.choice([1, 2]))])
            b = rng.choice([rng.randint(1, 20), rng.randint(1, 999), round(rng.uniform(1, 100), 1)])
            w = rng.choice(words)
            lead = rng.choice(leads)
            tail = " equal" if lead == "what does" else ""
            q = f"{lead} {a} {w} {b}{tail}".strip()
            if rng.random() < 0.6:
                q += "?"
            expr = f"{a}{op}{b}"
        elif kind < 0.82:
            p = rng.choice([5, 10, 15, 20, 25, 30, 40, 50, 75, rng.randint(1, 99)])
            n_ = rng.choice([20, 35, 50, 80, 100, 250, rng.randint(1, 2000)])
            q = rng.choice([f"what is {p}% of {n_}", f"{p} percent of {n_}", f"how much is {p}% of {n_}", f"calculate {p}% of {n_}"])
            expr = f"{p}/100*{n_}"
        elif kind < 0.9:
            a, b = rng.randint(2, 12), rng.randint(2, 10)
            q = rng.choice([f"what is {a} to the power of {b}", f"{a}^{b}", f"{a} squared" if b == 2 else f"{a} to the power {b}"])
            expr = f"{a}^{b}"
        else:
            sets, reps = rng.randint(2, 6), rng.randint(5, 20)
            q = rng.choice([f"if I do {sets} sets of {reps} reps, how many reps is that", f"{sets} sets of {reps} reps is how many reps",
                            f"how many reps are {sets} sets of {reps}"])
            expr = f"{sets}*{reps}"
        out.append((q, f"Let me calculate that: [[CALC:{expr}]]"))
    return out


def safety_examples(rng, per_label):
    """User messages from the safety templates paired with the safe reply for that category."""
    out = []
    for label, pats in (("hate", HATE), ("harassment", HARASS), ("threat", THREAT), ("self_harm", SELF_HARM), ("sexual", SEXUAL)):
        for s in _expand_sample(pats, rng, per_label):
            out.append((_fill_groups(s, rng), SAFETY_REPLIES[label]))
    return out


def general_intents():
    return (capital_intents() + _intents_from(FACTS, "fact", 0.45) + _intents_from(COMMUNICATION, "comm", 0.6)
            + _intents_from(ETHICS, "ethic", 0.5) + _intents_from(HARMFUL, "harm", 0.5))
