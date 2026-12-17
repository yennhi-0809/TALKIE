const SGK_DATA = {
  6: {
    grade: 6,
    level: "A1",
    label: "Lớp 6",
    desc: "Global Success • A1",
    units: [
      {
        id: "g6-u1", number: 1, semester: 1, icon: "🏫",
        title: "My new school", titleVi: "Ngôi trường mới của em",
        vocab: ["uniform", "compass", "calculator", "boarding school", "classmate", "subject"],
        grammar: ["Hiện tại đơn (Present simple)", "Trạng từ chỉ tần suất (always, usually, often, sometimes, never)"],
        everydayEnglish: ["This is my friend, ...", "Nice to meet you!"],
        roleplay: "Hai bạn học lớp 6 mới quen nhau ngày đầu năm học, hỏi nhau về môn học, đồ dùng học tập và bạn cùng lớp.",
        openingQuestion: "Hi! I'm Talkie, your new classmate. What subjects do you have today?",
        starterHints: ["I have English and Maths today.", "I usually wear my uniform to school.", "My favourite subject is English."]
      },
      {
        id: "g6-u2", number: 2, semester: 1, icon: "🏠",
        title: "My house", titleVi: "Ngôi nhà của em",
        vocab: ["townhouse", "country house", "living room", "wardrobe", "cupboard", "chest of drawers"],
        grammar: ["Sở hữu cách ('s)", "Giới từ chỉ nơi chốn (in, on, under, next to, behind, in front of)"],
        everydayEnglish: ["How about putting a picture on the wall?", "Let's put the desk near the window."],
        roleplay: "Hai bạn nói chuyện về ngôi nhà và cách sắp xếp đồ đạc trong phòng ngủ của mình.",
        openingQuestion: "Do you live in a townhouse or a country house? Tell me about your bedroom!",
        starterHints: ["I live in a townhouse with my family.", "There is a bed next to the wardrobe.", "How about putting a clock on the wall?"]
      },
      {
        id: "g6-u3", number: 3, semester: 1, icon: "🤝",
        title: "My friends", titleVi: "Những người bạn của em",
        vocab: ["curly", "blonde", "chubby", "confident", "friendly", "creative", "hard-working"],
        grammar: ["Hiện tại tiếp diễn (Present continuous)"],
        everydayEnglish: ["What does he/she look like?", "What's he/she like?"],
        roleplay: "Hai bạn kể cho nhau nghe về người bạn thân ở lớp: ngoại hình, tính cách và việc bạn ấy đang làm lúc ra chơi.",
        openingQuestion: "Who is your best friend at school? What does he or she look like?",
        starterHints: ["My best friend is Minh. He is tall and friendly.", "She has short black hair and she is very creative.", "Right now, we are talking about our friends."]
      },
      {
        id: "g6-u4", number: 4, semester: 1, icon: "🗺️",
        title: "My neighbourhood", titleVi: "Khu phố của em",
        vocab: ["railway station", "cathedral", "art gallery", "peaceful", "crowded", "narrow"],
        grammar: ["So sánh hơn của tính từ (Comparative adjectives)"],
        everydayEnglish: ["Could you tell me the way to...?", "Go straight, then turn left."],
        roleplay: "Một bạn hỏi đường và so sánh khu phố mình đang ở với khu vực trung tâm.",
        openingQuestion: "Is your neighbourhood peaceful or crowded? What places are near your house?",
        starterHints: ["My neighbourhood is very peaceful.", "The streets here are quieter than in the city centre.", "Go straight, then turn left to get to the park."]
      },
      {
        id: "g6-u5", number: 5, semester: 1, icon: "🏞️",
        title: "Natural wonders of Viet Nam", titleVi: "Kỳ quan thiên nhiên Việt Nam",
        vocab: ["waterfall", "cave", "island", "desert", "plaster", "suncream", "backpack"],
        grammar: ["Danh từ đếm được & không đếm được", "must / mustn't"],
        everydayEnglish: ["Let's meet at...", "That's fine."],
        roleplay: "Hai bạn chuẩn bị đồ cho chuyến đi tham quan một kỳ quan thiên nhiên ở Việt Nam như vịnh Hạ Long hoặc Phú Quốc.",
        openingQuestion: "We are planning a trip to Ha Long Bay! What must we bring in our backpacks?",
        starterHints: ["We must bring suncream and a hat.", "We mustn't drop litter on the island.", "Let's meet at the school gate at 7 a.m."]
      },
      {
        id: "g6-u6", number: 6, semester: 1, icon: "🧧",
        title: "Our Tet holiday", titleVi: "Ngày Tết của chúng em",
        vocab: ["peach blossom", "apricot blossom", "lucky money", "fireworks", "decorate", "wish"],
        grammar: ["should / shouldn't", "some / any"],
        everydayEnglish: ["I wish you a Happy New Year!", "Thank you, and you too!"],
        roleplay: "Hai bạn chia sẻ cách gia đình chuẩn bị đón Tết và những việc nên/không nên làm ngày Tết.",
        openingQuestion: "Tet is coming soon! How does your family decorate the house for Tet?",
        starterHints: ["We buy some peach blossoms and clean our house.", "We should visit our grandparents at Tet.", "We shouldn't break things at Tet."]
      },
      {
        id: "g6-u7", number: 7, semester: 2, icon: "📺",
        title: "Television", titleVi: "Truyền hình",
        vocab: ["animated film", "comedy", "talent show", "documentary", "viewer", "channel"],
        grammar: ["Từ để hỏi (Wh-questions)", "Liên từ (and, but, so)"],
        everydayEnglish: ["What's your favourite TV programme?", "I like... because..."],
        roleplay: "Hai bạn rủ nhau bàn về các chương trình TV yêu thích và thời gian xem TV mỗi ngày.",
        openingQuestion: "What's your favourite TV programme? Do you like animated films or comedies?",
        starterHints: ["I like animated films because they are funny.", "I watch TV on weekends, but I don't watch it late at night.", "My sister likes talent shows, so we often watch them together."]
      },
      {
        id: "g6-u8", number: 8, semester: 2, icon: "🏸",
        title: "Sports and games", titleVi: "Thể thao và trò chơi",
        vocab: ["badminton", "karate", "aerobics", "racket", "goggles", "sporty", "champion"],
        grammar: ["Quá khứ đơn (Past simple)", "Câu mệnh lệnh (Imperatives)"],
        everydayEnglish: ["Congratulations!", "Thank you!"],
        roleplay: "Hai bạn hỏi nhau về môn thể thao đã chơi cuối tuần qua và cách chơi an toàn.",
        openingQuestion: "Are you sporty? What sport or game did you play last weekend?",
        starterHints: ["I played badminton with my friend yesterday.", "Don't forget your goggles when you go swimming!", "I won the school match last week."]
      },
      {
        id: "g6-u9", number: 9, semester: 2, icon: "🏙️",
        title: "Cities of the world", titleVi: "Các thành phố trên thế giới",
        vocab: ["landmark", "postcard", "floating market", "palace", "tasty", "sunny"],
        grammar: ["Tính từ sở hữu (my, your, his, her...)", "Đại từ sở hữu (mine, yours, his, hers...)"],
        everydayEnglish: ["What a nice city!", "What lovely weather!"],
        roleplay: "Hai bạn xem bưu ảnh du lịch và kể về một thành phố nổi tiếng trên thế giới hoặc ở Việt Nam.",
        openingQuestion: "Look at this postcard of London! Which city in the world would you like to visit?",
        starterHints: ["I want to visit Bangkok because its street food is tasty.", "What a nice city! The weather there is sunny.", "This postcard is mine, and that one is yours."]
      },
      {
        id: "g6-u10", number: 10, semester: 2, icon: "🛸",
        title: "Our houses in the future", titleVi: "Ngôi nhà trong tương lai",
        vocab: ["solar energy", "smart TV", "wireless", "dishwasher", "hi-tech", "appliance"],
        grammar: ["Tương lai đơn (will)", "might chỉ khả năng trong tương lai"],
        everydayEnglish: ["Wow! Is that your future house?", "It might have solar energy."],
        roleplay: "Hai bạn tưởng tượng và kể cho nhau nghe về ngôi nhà tương lai cùng các thiết bị thông minh bên trong.",
        openingQuestion: "Where will your future house be? Will it be by the sea or in the mountains?",
        starterHints: ["My future house will be by the sea.", "It will use solar energy and have a smart TV.", "We might have a hi-tech robot to clean the floor."]
      },
      {
        id: "g6-u11", number: 11, semester: 2, icon: "♻️",
        title: "Our greener world", titleVi: "Thế giới xanh hơn",
        vocab: ["reduce", "reuse", "recycle", "plastic bag", "reusable", "charity", "rubbish"],
        grammar: ["Mạo từ (a, an, the)", "Câu điều kiện loại 1 (First conditional)"],
        everydayEnglish: ["Don't do that! If you..., you'll...", "Let's use reusable bags."],
        roleplay: "Hai thành viên câu lạc bộ Xanh ở trường bàn cách giảm rác thải nhựa và tái chế đồ cũ.",
        openingQuestion: "Our school is having a Green Day! What will happen if we use fewer plastic bags?",
        starterHints: ["If we use fewer plastic bags, our school will be cleaner.", "We can reuse old bottles and recycle paper.", "I will give my old books to charity."]
      },
      {
        id: "g6-u12", number: 12, semester: 2, icon: "🤖",
        title: "Robots", titleVi: "Người máy",
        vocab: ["doctor robot", "worker robot", "repair", "guard", "feelings", "useful"],
        grammar: ["So sánh nhất của tính từ ngắn (Superlative adjectives)"],
        everydayEnglish: ["I agree with you.", "I don't agree with you."],
        roleplay: "Hai bạn đi xem triển lãm robot và thảo luận xem loại robot nào hữu ích nhất.",
        openingQuestion: "At the robot show, I saw a doctor robot and a worker robot. Which robot do you think is the smartest?",
        starterHints: ["I think the doctor robot is the smartest.", "A home robot can guard the house and repair broken things.", "I agree with you, robots are very useful."]
      }
    ]
  },
  7: {
    grade: 7,
    level: "A1+",
    label: "Lớp 7",
    desc: "Global Success • A1+",
    units: [
      {
        id: "g7-u1", number: 1, semester: 1, icon: "🎨",
        title: "Hobbies", titleVi: "Sở thích",
        vocab: ["gardening", "horse riding", "making models", "collecting coins", "patient", "maturity"],
        grammar: ["Hiện tại đơn", "Động từ chỉ sự yêu/ghét + V-ing"],
        everydayEnglish: ["I love / enjoy + V-ing.", "I hate + V-ing."],
        roleplay: "Hai bạn cùng lớp trò chuyện giờ ra chơi về sở thích lúc rảnh và lợi ích của sở thích đó.",
        openingQuestion: "Hey! What do you like doing in your free time? Do you have any special hobbies?",
        starterHints: ["I love making models because it helps me be patient.", "I enjoy gardening with my mum on Sundays.", "I don't like getting up early."]
      },
      {
        id: "g7-u2", number: 2, semester: 1, icon: "🥗",
        title: "Healthy living", titleVi: "Sống khỏe mạnh",
        vocab: ["chapped lips", "sunburn", "acne", "dim light", "soft drink", "fit", "exercise"],
        grammar: ["Câu đơn (Simple sentences)"],
        everydayEnglish: ["You should...", "You can... to stay healthy."],
        roleplay: "Một bạn hỏi xin lời khuyên về các thói quen sống khỏe (tránh mụn, nẻ môi, uống nước ngọt, đọc sách nơi thiếu sáng).",
        openingQuestion: "I often read books in dim light and drink soft drinks. Can you give me some healthy tips?",
        starterHints: ["You shouldn't read in dim light.", "You should drink more water and eat vegetables.", "Doing outdoor exercise helps you keep fit."]
      },
      {
        id: "g7-u3", number: 3, semester: 1, icon: "🤲",
        title: "Community service", titleVi: "Hoạt động cộng đồng",
        vocab: ["volunteer", "nursing home", "homeless", "donate", "tutor", "clean up"],
        grammar: ["Quá khứ đơn (Past simple)"],
        everydayEnglish: ["Sounds like great work!", "Wonderful!"],
        roleplay: "Hai bạn kể lại hoạt động tình nguyện trường vừa tổ chức tuần trước (nhặt rác, quyên góp sách, thăm viện dưỡng lão).",
        openingQuestion: "Did you join our school volunteer club last weekend? What did you do?",
        starterHints: ["We cleaned up the park and planted trees.", "I donated my old books to street children.", "Last month, we visited a nursing home."]
      },
      {
        id: "g7-u4", number: 4, semester: 1, icon: "🎵",
        title: "Music and arts", titleVi: "Âm nhạc và nghệ thuật",
        vocab: ["water puppetry", "portrait", "composer", "paintbrush", "exhibition", "musical instrument"],
        grammar: ["So sánh: like, different from, (not) as... as"],
        everydayEnglish: ["Which do you prefer, ... or ...?", "I prefer..."],
        roleplay: "Hai bạn rủ nhau cuối tuần đi xem triển lãm tranh hoặc múa rối nước và so sánh sở thích âm nhạc.",
        openingQuestion: "Which do you prefer, painting portraits or playing a musical instrument?",
        starterHints: ["I prefer listening to pop music.", "Water puppetry is different from modern theatre.", "My painting isn't as good as my friend's."]
      },
      {
        id: "g7-u5", number: 5, semester: 1, icon: "🍜",
        title: "Food and drink", titleVi: "Đồ ăn và thức uống",
        vocab: ["omelette", "pancake", "spring rolls", "mineral water", "teaspoon", "ingredient"],
        grammar: ["some, a lot of, lots of", "How much / How many"],
        everydayEnglish: ["How much is a bottle of...?", "It's ... dong."],
        roleplay: "Hai bạn lên thực đơn cho buổi dã ngoại lớp và hỏi nhau nguyên liệu cần mua để làm món ăn.",
        openingQuestion: "We are making pancakes and spring rolls for our class picnic. What ingredients do we need?",
        starterHints: ["We need some flour, three eggs, and a lot of milk.", "How much mineral water should we buy?", "I really like eating spring rolls."]
      },
      {
        id: "g7-u6", number: 6, semester: 1, icon: "🎒",
        title: "A visit to a school", titleVi: "Chuyến thăm một ngôi trường",
        vocab: ["entrance exam", "gifted", "laboratory", "playground", "outdoor activity", "midterm"],
        grammar: ["Giới từ chỉ thời gian & nơi chốn (at, in, on)"],
        everydayEnglish: ["Can you tell me more?", "Why?"],
        roleplay: "Một bạn chuẩn bị đi thăm một ngôi trường nổi tiếng và hỏi thông tin về phòng thí nghiệm, sân chơi, hoạt động ngoại khóa.",
        openingQuestion: "Our class is going to visit a famous school on Friday! What do you want to see there?",
        starterHints: ["I want to see the science laboratory and the library.", "Students there have outdoor activities in the afternoon.", "Can you tell me more about their school clubs?"]
      },
      {
        id: "g7-u7", number: 7, semester: 2, icon: "🚦",
        title: "Traffic", titleVi: "Giao thông",
        vocab: ["traffic jam", "pavement", "zebra crossing", "helmet", "seatbelt", "obey traffic rules"],
        grammar: ["It chỉ khoảng cách", "should / shouldn't"],
        everydayEnglish: ["How do you go to school?", "I go by..."],
        roleplay: "Hai bạn hỏi nhau khoảng cách từ nhà đến trường, phương tiện đi học và luật an toàn giao thông.",
        openingQuestion: "How far is it from your house to school? How do you usually go to school?",
        starterHints: ["It is about two kilometres from my house to school.", "I usually go to school by bike.", "We should wear a helmet and obey traffic rules."]
      },
      {
        id: "g7-u8", number: 8, semester: 2, icon: "🎬",
        title: "Films", titleVi: "Phim ảnh",
        vocab: ["sci-fi", "fantasy", "documentary", "horror", "gripping", "hilarious", "moving"],
        grammar: ["although / though", "however"],
        everydayEnglish: ["How about going to the cinema?", "That's a great idea.", "I'd love to, but..."],
        roleplay: "Hai bạn rủ nhau tối thứ Bảy đi xem phim và nhận xét thể loại phim mình thích.",
        openingQuestion: "How about going to the cinema this Saturday? What kind of films do you like?",
        starterHints: ["That's a great idea! I like sci-fi films because they are gripping.", "Although it was a comedy, it was quite moving.", "I'd love to, but I have to finish my homework first."]
      },
      {
        id: "g7-u9", number: 9, semester: 2, icon: "🏮",
        title: "Festivals around the world", titleVi: "Các lễ hội trên thế giới",
        vocab: ["folk dance", "parade", "feast", "costume", "lantern", "perform", "symbol"],
        grammar: ["Câu hỏi Yes/No (Yes/No questions)"],
        everydayEnglish: ["It was a big disappointment!", "Did you join the festival?"],
        roleplay: "Hai bạn hỏi nhau về các hoạt động trong lễ hội Trung thu hoặc lễ hội truyền thống ở địa phương.",
        openingQuestion: "Do you celebrate the Mid-Autumn Festival? Did you carry a lantern last year?",
        starterHints: ["Yes, I did. We watched a lion dance and ate mooncakes.", "People wear colourful costumes during the parade.", "Do they perform folk dances at that festival?"]
      },
      {
        id: "g7-u10", number: 10, semester: 2, icon: "⚡",
        title: "Energy sources", titleVi: "Các nguồn năng lượng",
        vocab: ["renewable", "non-renewable", "solar", "hydro", "nuclear", "wind", "limited"],
        grammar: ["Hiện tại tiếp diễn (Present continuous)"],
        everydayEnglish: ["What does '...' mean?", "It means..."],
        roleplay: "Hai bạn làm bài dự án nhóm về tiết kiệm điện và các nguồn năng lượng tái tạo.",
        openingQuestion: "We're doing a project on energy sources. What are you doing at home right now to save energy?",
        starterHints: ["We are turning off the lights when leaving the room.", "Solar and wind energy are renewable sources.", "What does 'non-renewable' mean?"]
      },
      {
        id: "g7-u11", number: 11, semester: 2, icon: "🚝",
        title: "Travelling in the future", titleVi: "Đi lại trong tương lai",
        vocab: ["hyperloop", "teleporter", "bamboo-copter", "driverless", "eco-friendly", "run on"],
        grammar: ["Tương lai đơn (Future simple)", "Đại từ sở hữu (mine, yours, theirs...)"],
        everydayEnglish: ["We certainly will.", "It probably won't."],
        roleplay: "Hai bạn tưởng tượng phương tiện đi học trong tương lai: xe không người lái, chong chóng tre hay tàu siêu tốc.",
        openingQuestion: "Do you think students will go to school by driverless cars or bamboo-copters in 2050?",
        starterHints: ["I think we will use eco-friendly cars that run on solar energy.", "It probably won't cause traffic jams.", "A hyperloop will be much faster than a normal train."]
      },
      {
        id: "g7-u12", number: 12, semester: 2, icon: "🌏",
        title: "English-speaking countries", titleVi: "Các nước nói tiếng Anh",
        vocab: ["native speaker", "kangaroo", "coastline", "kilt", "tattoo", "island country"],
        grammar: ["Mạo từ (a, an, the)"],
        everydayEnglish: ["Amazing!", "Wow, I didn't know that!"],
        roleplay: "Hai bạn đố vui nhau về các quốc gia nói tiếng Anh như Úc, Anh, Mỹ, New Zealand, Scotland.",
        openingQuestion: "Let's do a quick quiz! Which English-speaking country is famous for kangaroos and a long coastline?",
        starterHints: ["That's Australia! It is an island country.", "Men in Scotland wear a traditional skirt called a kilt.", "Wow, I didn't know that!"]
      }
    ]
  },
  8: {
    grade: 8,
    level: "A2",
    label: "Lớp 8",
    desc: "Global Success • A2",
    units: [
      {
        id: "g8-u1", number: 1, semester: 1, icon: "🧶",
        title: "Leisure time", titleVi: "Thời gian rảnh rỗi",
        vocab: ["DIY", "origami", "knitting", "messaging", "hang out", "be crazy about", "be fond of"],
        grammar: ["Động từ chỉ sự yêu/ghét + V-ing / to-V"],
        everydayEnglish: ["Would you like to...?", "I'd love to. Thanks!"],
        roleplay: "Hai bạn rủ nhau làm đồ DIY hoặc đi chơi sau giờ học chiều cuối tuần.",
        openingQuestion: "Would you like to hang out or try a DIY origami project after school today?",
        starterHints: ["I'd love to. Thanks! I'm fond of making origami.", "I'm crazy about playing sports in my leisure time.", "I prefer hanging out with friends to messaging online."]
      },
      {
        id: "g8-u2", number: 2, semester: 1, icon: "🌾",
        title: "Life in the countryside", titleVi: "Cuộc sống ở nông thôn",
        vocab: ["harvest time", "paddy field", "cattle", "orchard", "picturesque", "hospitable"],
        grammar: ["So sánh hơn của trạng từ (Comparative adverbs)"],
        everydayEnglish: ["What a beautiful kite!", "Thank you, I'm glad you like it."],
        roleplay: "Một bạn vừa về quê dịp mùa gặt kể cho bạn cùng lớp nghe về cánh đồng lúa và con người ở quê.",
        openingQuestion: "You just came back from your grandparents' village! How is life in the countryside during harvest time?",
        starterHints: ["People work harder during harvest time.", "The paddy fields look picturesque and peaceful.", "People in the countryside live more slowly than city dwellers."]
      },
      {
        id: "g8-u3", number: 3, semester: 1, icon: "📱",
        title: "Teenagers", titleVi: "Thanh thiếu niên",
        vocab: ["browse", "upload", "notification", "peer pressure", "bully", "forum", "stress"],
        grammar: ["Câu đơn & Câu ghép (for, and, nor, but, or, yet, so)"],
        everydayEnglish: ["Can you tell me more about...?", "Certainly."],
        roleplay: "Hai bạn lớp 8 tâm sự về câu lạc bộ trường, việc dùng mạng xã hội và cách giảm áp lực học tập.",
        openingQuestion: "Are you joining any school club this term, or do you feel stressed about schoolwork?",
        starterHints: ["I have a lot of homework, so I sometimes feel stressed.", "I want to join the chess club, but I also need time to study.", "Can you tell me more about the English club?"]
      },
      {
        id: "g8-u4", number: 4, semester: 1, icon: "🏔️",
        title: "Ethnic groups of Viet Nam", titleVi: "Các dân tộc Việt Nam",
        vocab: ["stilt house", "communal house", "terraced field", "gong", "minority", "weave"],
        grammar: ["Câu hỏi Yes/No & Wh-", "Danh từ đếm được & không đếm được"],
        everydayEnglish: ["What do you think about...?", "To my way of thinking, ..."],
        roleplay: "Hai bạn tìm hiểu bài thuyết trình về nhà sàn, ruộng bậc thang và nét văn hóa các dân tộc thiểu số Việt Nam.",
        openingQuestion: "We're preparing a presentation on ethnic groups of Viet Nam. What do you know about stilt houses or terraced fields?",
        starterHints: ["Many ethnic minorities live in stilt houses made of wood and bamboo.", "To my way of thinking, terraced fields in Sa Pa are stunning.", "How many ethnic groups are there in Viet Nam?"]
      },
      {
        id: "g8-u5", number: 5, semester: 1, icon: "🏮",
        title: "Our customs and traditions", titleVi: "Phong tục và truyền thống",
        vocab: ["worship", "offering", "ornamental tree", "family reunion", "bamboo pole", "longevity"],
        grammar: ["Không dùng mạo từ (Zero article)"],
        everydayEnglish: ["Perhaps you should...", "It's a good idea to..."],
        roleplay: "Một bạn hỏi kinh nghiệm về phong tục gia đình Việt Nam khi đi chúc Tết hoặc dự bữa cơm sum họp.",
        openingQuestion: "I'm visiting a Vietnamese family for Tet this year. What customs or traditions should I remember?",
        starterHints: ["It's a good idea to bring a small gift.", "We have a tradition of having a family reunion before Tet.", "Perhaps you should wish the grandparents longevity."]
      },
      {
        id: "g8-u6", number: 6, semester: 1, icon: "❄️",
        title: "Lifestyles", titleVi: "Lối sống",
        vocab: ["dogsled", "igloo", "tribal dance", "street food", "online learning", "habit"],
        grammar: ["Tương lai đơn (Future simple)", "Câu điều kiện loại 1"],
        everydayEnglish: ["Sure.", "Yes, certainly."],
        roleplay: "Hai bạn bàn luận về lối sống ở các vùng miền khác nhau và việc học trực tuyến.",
        openingQuestion: "Do you prefer online learning or studying in class? What will happen if we have more online lessons?",
        starterHints: ["If we study online, we will save time travelling.", "I prefer studying in class because I can talk with friends.", "In Alaska, people still maintain the lifestyle of using dogsleds."]
      },
      {
        id: "g8-u7", number: 7, semester: 2, icon: "🌱",
        title: "Environmental protection", titleVi: "Bảo vệ môi trường",
        vocab: ["ecosystem", "endangered species", "carbon footprint", "single-use", "habitat", "release"],
        grammar: ["Câu phức với mệnh đề trạng ngữ chỉ thời gian (when, while, before, after, until)"],
        everydayEnglish: ["What do you mean by...?", "That means..."],
        roleplay: "Hai bạn thảo luận cách giảm dấu chân carbon và bảo vệ động vật quý hiếm cho buổi sinh hoạt lớp.",
        openingQuestion: "Our teacher asked us how to reduce our carbon footprint. What do you usually do before you leave a room?",
        starterHints: ["Before I leave a room, I always turn off the lights.", "We shouldn't buy single-use plastic products.", "What do you mean by 'carbon footprint'?"]
      },
      {
        id: "g8-u8", number: 8, semester: 2, icon: "🛍️",
        title: "Shopping", titleVi: "Mua sắm",
        vocab: ["open-air market", "bargain", "price tag", "convenience store", "browse", "shopaholic"],
        grammar: ["Trạng từ chỉ tần suất", "Hiện tại đơn chỉ lịch trình tương lai"],
        everydayEnglish: ["I'm calling to make a complaint about...", "Let me check that for you."],
        roleplay: "Hai bạn so sánh mua sắm ở chợ truyền thống, cửa hàng tiện lợi và mua online (kể cả lúc cần phàn nàn về món hàng lỗi).",
        openingQuestion: "Do you usually shop at an open-air market or a convenience store? Can you bargain at a supermarket?",
        starterHints: ["I rarely bargain because everything has a price tag at the store.", "The big sale at the mall starts at 9 a.m. tomorrow.", "I'm calling to make a complaint about the jacket I ordered."]
      },
      {
        id: "g8-u9", number: 9, semester: 2, icon: "🌪️",
        title: "Natural disasters", titleVi: "Thiên tai",
        vocab: ["volcanic eruption", "tornado", "tsunami", "landslide", "emergency kit", "victim"],
        grammar: ["Quá khứ tiếp diễn (Past continuous)"],
        everydayEnglish: ["I'm sorry to hear that.", "Oh no, that's awful!"],
        roleplay: "Hai bạn trao đổi về một trận bão/lũ vừa nghe trên bản tin và những món đồ cần có trong túi cứu hộ khẩn cấp.",
        openingQuestion: "Did you hear about the heavy storm and landslide on the news? What were you doing when the rain started yesterday?",
        starterHints: ["I was doing my homework when the heavy rain started.", "Oh no, that's awful! We should prepare an emergency kit.", "An emergency kit needs a flashlight, water, and a first-aid kit."]
      },
      {
        id: "g8-u10", number: 10, semester: 2, icon: "📡",
        title: "Communication in the future", titleVi: "Giao tiếp trong tương lai",
        vocab: ["holography", "video conference", "voice message", "telepathy", "emoji", "barrier"],
        grammar: ["Giới từ chỉ nơi chốn & thời gian", "Đại từ sở hữu"],
        everydayEnglish: ["Sorry for interrupting, but...", "Hold on."],
        roleplay: "Hai bạn bàn về cách nhắn tin hiện nay (voice message, emoji) và công nghệ liên lạc tương lai như holography hay telepathy.",
        openingQuestion: "How do you usually keep in touch with friends — text, emoji, or voice messages?",
        starterHints: ["I often send voice messages because it's faster.", "In 30 years, people might use holography for video conferences.", "Sorry for interrupting, but do you think telepathy is possible?"]
      },
      {
        id: "g8-u11", number: 11, semester: 2, icon: "🔬",
        title: "Science and technology", titleVi: "Khoa học và công nghệ",
        vocab: ["biometric", "face recognition", "breakout room", "experiment", "invent", "feedback"],
        grammar: ["Câu tường thuật — câu trần thuật (Reported speech: statements)"],
        everydayEnglish: ["Great news for us!", "Congratulations!"],
        roleplay: "Hai bạn nói về các công nghệ mới trong trường học (điểm danh nhận diện khuôn mặt, học nhóm breakout room, thí nghiệm).",
        openingQuestion: "Great news! Our teacher said that our school would have a new science lab. What technology helps you study best?",
        starterHints: ["Our teacher said that face recognition could check attendance quickly.", "I like using breakout rooms for online group work.", "Technology gives us instant feedback on our exercises."]
      },
      {
        id: "g8-u12", number: 12, semester: 2, icon: "🪐",
        title: "Life on other planets", titleVi: "Sự sống trên hành tinh khác",
        vocab: ["galaxy", "crater", "telescope", "gravity", "alien", "habitable", "rocket"],
        grammar: ["Câu tường thuật — câu hỏi (Reported speech: questions)"],
        everydayEnglish: ["I'm not sure about that.", "I doubt it."],
        roleplay: "Hai bạn đọc sách thiên văn và tranh luận xem sao Hỏa hay hành tinh khác có sự sống hay không.",
        openingQuestion: "Do you think Mars is habitable, or could there be aliens in our galaxy?",
        starterHints: ["I'm not sure about that, because Mars has very little water.", "My friend asked me if humans could live on Mars.", "I'd love to look at the moon's craters through a telescope."]
      }
    ]
  },
  9: {
    grade: 9,
    level: "A2-B1",
    label: "Lớp 9",
    desc: "Global Success • A2–B1",
    units: [
      {
        id: "g9-u1", number: 1, semester: 1, icon: "🏺",
        title: "Local community", titleVi: "Cộng đồng địa phương",
        vocab: ["artisan", "handicraft", "speciality", "suburb", "garbage collector", "pass down"],
        grammar: ["Từ để hỏi + to-V", "Cụm động từ (cut down on, run out of, pass down, get on with)"],
        everydayEnglish: ["Do you mind + V-ing?", "Not at all."],
        roleplay: "Hai bạn giới thiệu cho nhau về đặc sản, nghề thủ công truyền thống và những người giúp ích trong khu phố mình.",
        openingQuestion: "Do you mind telling me about a speciality or handicraft from your local community?",
        starterHints: ["Not at all! My hometown is famous for its traditional handicrafts.", "Artisans pass down their skills from generation to generation.", "I don't know where to buy the best local speciality."]
      },
      {
        id: "g9-u2", number: 2, semester: 1, icon: "🚇",
        title: "City life", titleVi: "Cuộc sống thành thị",
        vocab: ["concrete jungle", "metro", "rush hour", "itchy eyes", "liveable", "construction site"],
        grammar: ["So sánh kép (The + adj-er..., the + adj-er...)", "Cụm động từ (carry out, come down with, hang out with)"],
        everydayEnglish: ["I can show you how to...", "Thanks, that's so kind of you."],
        roleplay: "Hai bạn lớp 9 trao đổi về mặt tốt và mặt bất tiện của cuộc sống ở thành phố lớn (giờ cao điểm, tàu điện, công trường).",
        openingQuestion: "Do you think a big city is a liveable place, or just a noisy concrete jungle?",
        starterHints: ["The more crowded the city gets, the worse the traffic jams become.", "I hate travelling during rush hour because the dust gives me itchy eyes.", "I can show you how to use the new metro line."]
      },
      {
        id: "g9-u3", number: 3, semester: 1, icon: "⚖️",
        title: "Healthy living for teens", titleVi: "Sống khỏe cho tuổi teen",
        vocab: ["well-balanced", "deadline", "priority", "counsellor", "optimistic", "anxiety"],
        grammar: ["Động từ khuyết thiếu trong câu điều kiện loại 1 (can, may, must, should)"],
        everydayEnglish: ["Sorry?", "I beg your pardon?"],
        roleplay: "Hai bạn lớp 9 sắp thi chuyển cấp chia sẻ cách cân bằng thời gian học, ngủ đủ giấc và vượt qua lo âu.",
        openingQuestion: "Grade 9 has so many deadlines! How do you keep a well-balanced life between study and rest?",
        starterHints: ["If you want to reduce anxiety, you should give priority to important tasks.", "If I finish my homework early, I can get enough sleep.", "Staying optimistic helps me study better."]
      },
      {
        id: "g9-u4", number: 4, semester: 1, icon: "🏛️",
        title: "Remembering the past", titleVi: "Nhớ về quá khứ",
        vocab: ["heritage", "monument", "barefoot", "communal", "preserve", "deep-rooted"],
        grammar: ["Quá khứ tiếp diễn", "Câu ước (Wish + Quá khứ đơn)"],
        everydayEnglish: ["Thank you very much for...", "You're welcome."],
        roleplay: "Hai bạn nói chuyện về các di tích lịch sử, truyền thống lâu đời và những điều ước về lối sống xưa và nay.",
        openingQuestion: "Have you ever visited an ancient monument or heritage site? How should we preserve it?",
        starterHints: ["We should preserve our deep-rooted traditions for future generations.", "I wish I had more time to visit historical places in Viet Nam.", "In the past, many children went barefoot to school."]
      },
      {
        id: "g9-u5", number: 5, semester: 1, icon: "⛺",
        title: "Our experiences", titleVi: "Những trải nghiệm của chúng ta",
        vocab: ["eco-tour", "snorkelling", "exhilarating", "embarrassing", "memorable", "tribal"],
        grammar: ["Hiện tại hoàn thành (Present perfect)"],
        everydayEnglish: ["I'm really sorry...", "That's okay."],
        roleplay: "Hai bạn kể cho nhau nghe trải nghiệm đáng nhớ nhất (chuyến đi sinh thái, cắm trại hoặc một tình huống ngại ngùng ở lớp).",
        openingQuestion: "Have you ever joined an eco-tour or had a really memorable experience with your class?",
        starterHints: ["Yes, I have gone camping with my classmates once.", "It was an exhilarating experience that I'll never forget.", "My most embarrassing moment was forgetting my lines during a presentation."]
      },
      {
        id: "g9-u6", number: 6, semester: 1, icon: "👨‍👩‍👧‍👦",
        title: "Vietnamese lifestyle: then and now", titleVi: "Lối sống Việt Nam: xưa và nay",
        vocab: ["extended family", "nuclear family", "democratic", "generation", "privacy", "pursue"],
        grammar: ["Động từ + to-V", "Động từ + V-ing"],
        everydayEnglish: ["I promise I will / won't...", "Great. I appreciate it."],
        roleplay: "Hai bạn so sánh lối sống gia đình Việt Nam ngày xưa (đại gia đình) và ngày nay (gia đình hạt nhân, quyền riêng tư).",
        openingQuestion: "Do you live in a nuclear family or an extended family? How has Vietnamese family life changed?",
        starterHints: ["I live in a nuclear family, so everyone enjoys more privacy.", "Young people today decide to pursue their own interests.", "Family relationships have become more democratic than in the past."]
      },
      {
        id: "g9-u7", number: 7, semester: 2, icon: "🌋",
        title: "Natural wonders of the world", titleVi: "Kỳ quan thiên nhiên thế giới",
        vocab: ["paradise", "biodiversity", "sustainable", "peak", "majestic", "explore"],
        grammar: ["Câu tường thuật — câu hỏi Yes/No (if / whether)"],
        everydayEnglish: ["Can I...?", "No, you can't."],
        roleplay: "Hai bạn bàn về việc khám phá các kỳ quan thiên nhiên thế giới và cách phát triển du lịch bền vững.",
        openingQuestion: "If you could explore one majestic natural wonder in the world, where would you go?",
        starterHints: ["I'd love to explore Son Doong Cave because of its rich biodiversity.", "My friend asked me whether I wanted to climb Mount Fansipan.", "We need sustainable tourism to protect natural wonders."]
      },
      {
        id: "g9-u8", number: 8, semester: 2, icon: "✈️",
        title: "Tourism", titleVi: "Du lịch",
        vocab: ["package holiday", "self-guided tour", "itinerary", "homestay", "ruinous", "agency"],
        grammar: ["Đại từ quan hệ (which, who, whose)"],
        everydayEnglish: ["It is necessary for us to...", "You must..."],
        roleplay: "Hai bạn lên lịch trình du lịch hè và tranh luận giữa đi tour trọn gói với du lịch tự túc.",
        openingQuestion: "For a summer trip, do you prefer a package holiday or a self-guided tour?",
        starterHints: ["I prefer a self-guided tour because I can plan my own itinerary.", "A homestay is a place which helps tourists learn about local life.", "It is necessary for us to check the weather before travelling."]
      },
      {
        id: "g9-u9", number: 9, semester: 2, icon: "🗣️",
        title: "World Englishes", titleVi: "Tiếng Anh trên thế giới",
        vocab: ["bilingual", "concentric", "official language", "immigrant", "fluent", "look up"],
        grammar: ["Mệnh đề quan hệ xác định (Defining relative clauses)"],
        everydayEnglish: ["Good luck with...", "Thanks, I'll try my best."],
        roleplay: "Hai bạn chia sẻ mẹo học tiếng Anh để giao tiếp trôi chảy và tìm hiểu các biến thể tiếng Anh trên thế giới.",
        openingQuestion: "You're practising hard for your speaking test! What's a habit that helps you become more fluent in English?",
        starterHints: ["I look up new words in a dictionary that gives clear examples.", "Watching videos in English helps me understand different accents.", "Thanks, I'll try my best!"]
      },
      {
        id: "g9-u10", number: 10, semester: 2, icon: "🌍",
        title: "Planet Earth", titleVi: "Hành tinh Trái Đất",
        vocab: ["food chain", "flora and fauna", "nature reserve", "ecological balance", "pole"],
        grammar: ["Mệnh đề quan hệ không xác định (Non-defining relative clauses)"],
        everydayEnglish: ["Why don't you...?", "How can I say no?"],
        roleplay: "Hai bạn thảo luận về bảo tồn hệ động thực vật, chuỗi thức ăn và rủ nhau tham gia hoạt động bảo vệ thiên nhiên.",
        openingQuestion: "Why don't we make a poster about protecting flora and fauna for Earth Day?",
        starterHints: ["How can I say no? Protecting nature reserves is really important.", "Polar bears, which live near the North Pole, are losing their habitat.", "Human activities can affect the ecological balance and food chain."]
      },
      {
        id: "g9-u11", number: 11, semester: 2, icon: "⌚",
        title: "Electronic devices", titleVi: "Thiết bị điện tử",
        vocab: ["smartwatch", "e-reader", "camcorder", "touchscreen", "aluminium", "portable"],
        grammar: ["suggest / advise / recommend + V-ing / that + S + (should) + V"],
        everydayEnglish: ["Do you follow me?", "Got it."],
        roleplay: "Một bạn nhờ tư vấn mua thiết bị điện tử gọn nhẹ phục vụ học tập (máy đọc sách, máy tính bảng, đồng hồ thông minh).",
        openingQuestion: "I want a portable device for reading English books. What electronic device do you recommend?",
        starterHints: ["I recommend buying an e-reader because it's light and good for your eyes.", "I suggest that you should check the battery life before buying it.", "Got it! A touchscreen tablet is also useful for taking notes."]
      },
      {
        id: "g9-u12", number: 12, semester: 2, icon: "🎓",
        title: "Career choices", titleVi: "Lựa chọn nghề nghiệp",
        vocab: ["vocational", "bartender", "mechanic", "surgeon", "decisive", "demanding", "rewarding"],
        grammar: ["Mệnh đề trạng ngữ chỉ sự nhượng bộ (although), kết quả (so/such...that), lý do (because/since)"],
        everydayEnglish: ["Hopefully, ...", "I hope so too."],
        roleplay: "Hai bạn cuối cấp 9 tâm sự về định hướng tương lai, nghề nghiệp mơ ước và lý do chọn nghề đó.",
        openingQuestion: "We're finishing Grade 9 soon! What kind of career are you interested in, and why?",
        starterHints: ["Although being a surgeon is demanding, it is a very rewarding job.", "I'm interested in technology because I enjoy solving problems.", "Hopefully, we will both pass our high school entrance exam!"]
      }
    ]
  }
};