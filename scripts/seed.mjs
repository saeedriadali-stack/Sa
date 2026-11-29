// One-time generator for the starter dataset. Everything it writes is a draft:
// reviewed=false until the pharmacist approves it in the in-app editor.
// After the first real edits are merged, the JSON files in data/ are the source of truth.
import { writeFileSync } from 'node:fs'

const lines = (s) => s.trim().split('\n').map((l) => l.trim()).filter(Boolean)
const list = (s) => (s ? s.split(';').map((x) => x.trim()).filter(Boolean) : [])
const out = (name, arr) =>
  writeFileSync(new URL(`../data/${name}.json`, import.meta.url), '[\n' + arr.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n')

// id|ar|color
const categories = lines(`
analgesic|مسكنات وخافضات حرارة|#C2410C
antibiotic|مضادات حيوية|#0369A1
cardio|القلب والضغط|#B91C1C
lipid|الكوليسترول|#A16207
blood|مميعات الدم|#9F1239
diabetes|السكري|#6D28D9
gi|المعدة والهضم|#15803D
allergy|الحساسية|#BE185D
resp|التنفس والسعال|#0E7490
derm|الجلدية|#B45309
antifungal|مضادات الفطريات والفيروسات|#4D7C0F
neuro|الأعصاب والنفسية|#4338CA
hormone|الهرمونات والغدة|#7E22CE
vitamin|الفيتامينات والمكملات|#CA8A04
urology|المسالك والبروستاتا|#0F766E
`).map((l) => { const [id, ar, color] = l.split('|'); return { id, ar, color } })

// id|en|ar|category|otc|uses|sideEffects|warnings
const ingredients = lines(`
paracetamol|Paracetamol|باراسيتامول|analgesic|1|تسكين الألم الخفيف والمتوسط;خفض الحرارة|آمن بالجرعات المعتادة;طفح جلدي نادر|الجرعة الزائدة تؤذي الكبد;انتبه لوجوده في أدوية الرشح المركّبة حتى لا تتكرر الجرعة
ibuprofen|Ibuprofen|إيبوبروفين|analgesic|1|تسكين الألم والالتهاب;خفض الحرارة;آلام الدورة الشهرية|حرقة وألم في المعدة;غثيان;دوخة|يؤخذ بعد الأكل;يُتجنب مع قرحة المعدة وأمراض الكلى;يُتجنب في الثلث الأخير من الحمل
diclofenac|Diclofenac|ديكلوفيناك|analgesic|0|آلام المفاصل والعضلات;الالتهابات الروماتيزمية|ألم معدة;غثيان;ارتفاع ضغط الدم|يؤخذ بعد الأكل;يُتجنب مع قرحة المعدة وأمراض القلب والكلى;يُتجنب في الثلث الأخير من الحمل
naproxen|Naproxen|نابروكسين|analgesic|0|آلام المفاصل والعضلات;آلام الدورة الشهرية|حرقة معدة;صداع;دوخة|يؤخذ بعد الأكل;يُتجنب مع قرحة المعدة وأمراض الكلى
dipyrone|Dipyrone (Metamizole)|ديبيرون (ميتاميزول)|analgesic|1|تسكين الألم المتوسط والشديد;خفض الحرارة العالية|هبوط في الضغط;تفاعلات تحسسية|نادراً يسبب نقصاً حاداً في كريات الدم البيضاء: راجع الطبيب عند حرارة أو التهاب حلق مفاجئ;يُتجنب في الحمل والرضاعة إلا بإشراف طبي
etodolac|Etodolac|إيتودولاك|analgesic|0|آلام المفاصل والتهابها;الألم الحاد|ألم معدة;غثيان;دوخة|يؤخذ بعد الأكل;يُتجنب مع قرحة المعدة وأمراض الكلى
celecoxib|Celecoxib|سيليكوكسيب|analgesic|0|التهاب المفاصل;الألم الحاد|ألم بطن;تورم القدمين;ارتفاع الضغط|يُستخدم بحذر مع أمراض القلب;يُتجنب عند حساسية السلفا
etoricoxib|Etoricoxib|إيتوريكوكسيب|analgesic|0|التهاب المفاصل;النقرس الحاد|ارتفاع الضغط;تورم القدمين;ألم معدة|يُتجنب مع ضغط الدم غير المضبوط وأمراض القلب
tramadol|Tramadol|ترامادول|analgesic|0|الألم المتوسط إلى الشديد|غثيان;دوخة ونعاس;إمساك|قد يسبب الاعتياد;لا يُجمع مع الكحول أو المهدئات;يُتجنب مع الصرع
amoxicillin|Amoxicillin|أموكسيسيلين|antibiotic|0|التهابات الحلق والأذن والجيوب;التهابات الصدر والبول|إسهال;طفح جلدي;غثيان|ممنوع عند حساسية البنسلين;يُكمل العلاج حتى آخره
clavulanic-acid|Clavulanic acid|حمض الكلافولانيك|antibiotic|0|يُضاف إلى الأموكسيسيلين ليوسّع فعاليته ضد البكتيريا المقاومة|إسهال;غثيان|يؤخذ مع الأكل لتقليل اضطراب المعدة
cefuroxime|Cefuroxime|سيفوروكسيم|antibiotic|0|التهابات الجهاز التنفسي;التهابات البول والجلد|إسهال;غثيان;طفح|يُستخدم بحذر عند حساسية البنسلين;يؤخذ بعد الأكل
cephalexin|Cephalexin|سيفالكسين|antibiotic|0|التهابات الجلد والحلق والبول|إسهال;غثيان;طفح|يُستخدم بحذر عند حساسية البنسلين
azithromycin|Azithromycin|أزيثرومايسين|antibiotic|0|التهابات الجهاز التنفسي;بعض التهابات الجلد|إسهال;ألم بطن;غثيان|يُستخدم بحذر مع اضطراب نظم القلب
clarithromycin|Clarithromycin|كلاريثرومايسين|antibiotic|0|التهابات الجهاز التنفسي;علاج جرثومة المعدة ضمن علاج ثلاثي|طعم معدني;إسهال;غثيان|يتداخل مع أدوية كثيرة منها أدوية الكوليسترول
ciprofloxacin|Ciprofloxacin|سيبروفلوكساسين|antibiotic|0|التهابات المسالك البولية;بعض التهابات الأمعاء|غثيان;إسهال;دوخة|قد يسبب التهاب الأوتار;لا يؤخذ مع الحليب أو مضادات الحموضة;يُتجنب للأطفال والحوامل
levofloxacin|Levofloxacin|ليفوفلوكساسين|antibiotic|0|التهابات الصدر والجيوب;التهابات البول|غثيان;صداع;أرق|قد يسبب التهاب الأوتار;يُتجنب للأطفال والحوامل
doxycycline|Doxycycline|دوكسيسايكلين|antibiotic|0|حب الشباب;بعض التهابات الصدر والجلد|حساسية من الشمس;حرقة في المريء;غثيان|يؤخذ مع كوب ماء كامل ودون استلقاء بعده;يُتجنب للحوامل والأطفال دون 8 سنوات
metronidazole|Metronidazole|ميترونيدازول|antibiotic|0|التهابات اللثة والأسنان;بعض التهابات الأمعاء والمهبل|طعم معدني;غثيان;بول داكن|ممنوع مع الكحول أثناء العلاج وبعده بيومين
nitrofurantoin|Nitrofurantoin|نيتروفورانتوين|antibiotic|0|التهاب المثانة غير المعقّد|غثيان;بول داكن اللون;صداع|يؤخذ مع الأكل;يُتجنب مع ضعف الكلى وفي آخر الحمل
cotrimoxazole|Sulfamethoxazole + Trimethoprim|سلفاميثوكسازول + تريميثوبريم|antibiotic|0|التهابات المسالك البولية;بعض التهابات الصدر|غثيان;طفح جلدي;حساسية من الشمس|ممنوع عند حساسية السلفا;يُوقف عند ظهور طفح
amlodipine|Amlodipine|أملوديبين|cardio|0|ارتفاع ضغط الدم;الذبحة الصدرية|تورم الكاحلين;صداع;احمرار الوجه|لا يُوقف فجأة دون استشارة
atenolol|Atenolol|أتينولول|cardio|0|ارتفاع ضغط الدم;تسارع نبض القلب|برودة الأطراف;تعب;بطء النبض|يُستخدم بحذر مع الربو والسكري;لا يُوقف فجأة
bisoprolol|Bisoprolol|بيسوبرولول|cardio|0|ارتفاع ضغط الدم;قصور القلب;تنظيم النبض|تعب;بطء النبض;دوخة|لا يُوقف فجأة;يُستخدم بحذر مع الربو
carvedilol|Carvedilol|كارفيديلول|cardio|0|قصور القلب;ارتفاع ضغط الدم|دوخة;تعب;هبوط الضغط عند الوقوف|يؤخذ مع الأكل;لا يُوقف فجأة
enalapril|Enalapril|إنالابريل|cardio|0|ارتفاع ضغط الدم;قصور القلب|سعال جاف;دوخة;ارتفاع البوتاسيوم|ممنوع في الحمل;يُراجع الطبيب فوراً عند تورم الوجه أو الشفتين
ramipril|Ramipril|راميبريل|cardio|0|ارتفاع ضغط الدم;حماية القلب والكلى|سعال جاف;دوخة;ارتفاع البوتاسيوم|ممنوع في الحمل;يُراجع الطبيب فوراً عند تورم الوجه أو الشفتين
losartan|Losartan|لوسارتان|cardio|0|ارتفاع ضغط الدم;حماية الكلى عند مرضى السكري|دوخة;ارتفاع البوتاسيوم|ممنوع في الحمل
valsartan|Valsartan|فالسارتان|cardio|0|ارتفاع ضغط الدم;قصور القلب|دوخة;ارتفاع البوتاسيوم|ممنوع في الحمل
hydrochlorothiazide|Hydrochlorothiazide|هيدروكلوروثيازيد|cardio|0|ارتفاع ضغط الدم;احتباس السوائل|كثرة التبول;نقص البوتاسيوم;دوخة|يؤخذ صباحاً;يُستخدم بحذر مع النقرس
furosemide|Furosemide|فوروسيميد|cardio|0|احتباس السوائل;قصور القلب|كثرة التبول;نقص البوتاسيوم;جفاف|يؤخذ صباحاً;تُراقب الأملاح في الدم
spironolactone|Spironolactone|سبيرونولاكتون|cardio|0|قصور القلب;احتباس السوائل|ارتفاع البوتاسيوم;تضخم الثدي عند الرجال|تُراقب وظائف الكلى والبوتاسيوم
atorvastatin|Atorvastatin|أتورفاستاتين|lipid|0|خفض الكوليسترول;الوقاية من الجلطات|ألم عضلات;اضطراب هضمي|يُراجع الطبيب عند ألم عضلي شديد غير مبرَّر;ممنوع في الحمل
simvastatin|Simvastatin|سيمفاستاتين|lipid|0|خفض الكوليسترول|ألم عضلات;اضطراب هضمي|يؤخذ مساءً;يُتجنب عصير الجريب فروت;ممنوع في الحمل
rosuvastatin|Rosuvastatin|روزوفاستاتين|lipid|0|خفض الكوليسترول|ألم عضلات;صداع|يُراجع الطبيب عند ألم عضلي شديد;ممنوع في الحمل
aspirin|Aspirin (Acetylsalicylic acid)|أسبرين|blood|1|بجرعة منخفضة: الوقاية من الجلطات;بجرعة عادية: تسكين الألم وخفض الحرارة|تهيج المعدة;سهولة النزف|لا يُعطى للأطفال والمراهقين دون 16 سنة;يُتجنب مع قرحة المعدة
clopidogrel|Clopidogrel|كلوبيدوغريل|blood|0|الوقاية من الجلطات بعد الدعامات والنوبات القلبية|سهولة النزف والكدمات|يُبلَّغ الطبيب قبل أي عملية أو خلع سن
warfarin|Warfarin|وارفارين|blood|0|منع تجلط الدم|نزف;كدمات|يحتاج فحص INR دورياً;يتداخل مع أدوية وأطعمة كثيرة;ممنوع في الحمل
enoxaparin|Enoxaparin|إينوكسابارين|blood|0|الوقاية من الجلطات وعلاجها|كدمات مكان الحقن;نزف|يُحقن تحت الجلد حسب تعليمات الطبيب
rivaroxaban|Rivaroxaban|ريفاروكسابان|blood|0|منع الجلطات مع الرجفان الأذيني;علاج جلطات الأوردة|نزف;كدمات|يؤخذ مع الأكل;لا تُفوَّت الجرعات
apixaban|Apixaban|أبيكسابان|blood|0|منع الجلطات مع الرجفان الأذيني;علاج جلطات الأوردة|نزف;كدمات|لا تُفوَّت الجرعات;يُبلَّغ الطبيب قبل العمليات
metformin|Metformin|ميتفورمين|diabetes|0|السكري من النوع الثاني|غثيان;إسهال;طعم معدني|يؤخذ مع الأكل;يُوقف مؤقتاً قبل التصوير بالصبغة حسب تعليمات الطبيب
glibenclamide|Glibenclamide|غليبنكلاميد|diabetes|0|السكري من النوع الثاني|هبوط السكر;زيادة الوزن|يؤخذ قبل الأكل;لا تُهمل الوجبات
glimepiride|Glimepiride|غليميبيريد|diabetes|0|السكري من النوع الثاني|هبوط السكر;زيادة الوزن|يؤخذ مع الفطور;لا تُهمل الوجبات
sitagliptin|Sitagliptin|سيتاغليبتين|diabetes|0|السكري من النوع الثاني|صداع;التهاب الأنف والحلق|يُراجع الطبيب عند ألم بطن شديد
empagliflozin|Empagliflozin|إمباغليفلوزين|diabetes|0|السكري من النوع الثاني;قصور القلب|التهابات فطرية تناسلية;كثرة التبول|يُشرب ماء كافٍ;يُوقف مؤقتاً عند المرض الشديد أو قبل العمليات
insulin-glargine|Insulin glargine|إنسولين غلارجين|diabetes|0|إنسولين طويل المفعول لضبط السكر|هبوط السكر;تورم مكان الحقن|يُحفظ في الثلاجة;تُغيَّر أماكن الحقن
insulin-aspart|Insulin aspart|إنسولين أسبارت|diabetes|0|إنسولين سريع المفعول مع الوجبات|هبوط السكر|يُحقن قبل الأكل مباشرة;يُحفظ في الثلاجة
omeprazole|Omeprazole|أوميبرازول|gi|0|حموضة وارتجاع المريء;قرحة المعدة|صداع;ألم بطن;إسهال|يؤخذ قبل الفطور بنصف ساعة;الاستعمال الطويل يحتاج متابعة طبية
esomeprazole|Esomeprazole|إيزوميبرازول|gi|0|ارتجاع المريء;قرحة المعدة|صداع;ألم بطن;غازات|يؤخذ قبل الأكل بنصف ساعة
pantoprazole|Pantoprazole|بانتوبرازول|gi|0|ارتجاع المريء;قرحة المعدة|صداع;إسهال|يؤخذ قبل الفطور
lansoprazole|Lansoprazole|لانسوبرازول|gi|0|ارتجاع المريء;قرحة المعدة|صداع;إسهال|يؤخذ قبل الأكل بنصف ساعة
famotidine|Famotidine|فاموتيدين|gi|1|حرقة المعدة;الحموضة|صداع;دوخة;إمساك|تُعدَّل الجرعة مع ضعف الكلى
antacid|Aluminium + Magnesium hydroxide|هيدروكسيد الألمنيوم والمغنيسيوم|gi|1|تخفيف سريع لحرقة المعدة|إمساك أو إسهال|يُفصل ساعتين عن الأدوية الأخرى
simethicone|Simethicone|سيميثيكون|gi|1|الغازات والانتفاخ|نادرة|—
loperamide|Loperamide|لوبيراميد|gi|1|الإسهال الحاد|إمساك;انتفاخ|لا يُستخدم مع حرارة أو دم في البراز;لا يُعطى للأطفال الصغار
domperidone|Domperidone|دومبيريدون|gi|0|الغثيان والقيء|جفاف الفم;صداع|يُستخدم لأقصر مدة;بحذر مع أمراض القلب
metoclopramide|Metoclopramide|ميتوكلوبراميد|gi|0|الغثيان والقيء|نعاس;تململ;حركات لا إرادية|لا يُستخدم لفترة طويلة;بحذر عند الشباب والأطفال
hyoscine|Hyoscine butylbromide|هيوسين بيوتيل بروميد|gi|1|مغص وتقلصات البطن|جفاف الفم;تسارع النبض|يُتجنب مع الغلوكوما وتضخم البروستاتا
bisacodyl|Bisacodyl|بيساكوديل|gi|1|الإمساك العارض|مغص;إسهال|لا يُستخدم أكثر من أسبوع دون استشارة
lactulose|Lactulose|لاكتولوز|gi|1|الإمساك|غازات;انتفاخ|قد يحتاج يوماً أو يومين ليظهر أثره
loratadine|Loratadine|لوراتادين|allergy|1|حساسية الأنف والعين;الشرى والحكة|صداع;نعاس خفيف نادر|—
desloratadine|Desloratadine|ديسلوراتادين|allergy|1|حساسية الأنف;الشرى|جفاف الفم;تعب|—
cetirizine|Cetirizine|سيتيريزين|allergy|1|حساسية الأنف والعين;الشرى والحكة|نعاس;جفاف الفم|قد يسبب النعاس: انتبه عند القيادة
fexofenadine|Fexofenadine|فيكسوفينادين|allergy|1|حساسية الأنف الموسمية;الشرى|صداع;دوخة|لا يؤخذ مع عصائر الفواكه
dimetindene|Dimetindene|ديميتيندين|allergy|1|الحكة والحساسية;لدغات الحشرات (جل)|نعاس|قد يسبب النعاس
salbutamol|Salbutamol|سالبوتامول|resp|0|نوبات الربو وضيق النفس|رجفة اليدين;خفقان|إن احتجته أكثر من المعتاد راجع الطبيب
budesonide|Budesonide|بوديزونيد|resp|0|علاج وقائي للربو|بحة الصوت;فطريات الفم|تُغسل الفم بعد كل استعمال
formoterol|Formoterol|فورموتيرول|resp|0|موسّع قصبات طويل المفعول للربو والانسداد الرئوي|رجفة;خفقان|يُستخدم مع الكورتيزون المستنشق لا وحده
fluticasone|Fluticasone|فلوتيكازون|resp|0|علاج وقائي للربو;حساسية الأنف (بخاخ الأنف)|بحة الصوت;فطريات الفم|تُغسل الفم بعد كل استعمال
salmeterol|Salmeterol|سالميتيرول|resp|0|موسّع قصبات طويل المفعول|رجفة;خفقان;صداع|يُستخدم مع الكورتيزون المستنشق لا وحده
montelukast|Montelukast|مونتيلوكاست|resp|0|الوقاية من نوبات الربو;حساسية الأنف|صداع;ألم بطن|يُراجع الطبيب عند تغيرات في المزاج أو النوم
xylometazoline|Xylometazoline|زايلوميتازولين|resp|1|احتقان الأنف|جفاف ولسع في الأنف|لا يُستخدم أكثر من 5–7 أيام حتى لا يرتد الاحتقان
bromhexine|Bromhexine|برومهكسين|resp|1|السعال المصحوب ببلغم|اضطراب معدي خفيف|—
hydrocortisone|Hydrocortisone (topical)|هيدروكورتيزون (موضعي)|derm|1|التهاب وحكة الجلد الخفيفة|ترقق الجلد مع الاستعمال الطويل|لا يُستخدم على الوجه أو لأكثر من أسبوع دون استشارة
betamethasone|Betamethasone (topical)|بيتاميثازون (موضعي)|derm|0|الأكزيما والصدفية والتهابات الجلد|ترقق الجلد;تغير لون الجلد|كورتيزون قوي: لا يُستخدم على الوجه أو لفترة طويلة
fusidic-acid|Fusidic acid|حمض الفوسيديك|derm|0|التهابات الجلد البكتيرية|تهيج موضعي|لا يُستخدم لأكثر من أسبوعين
mupirocin|Mupirocin|موبيروسين|derm|0|التهابات الجلد البكتيرية;القوباء|حرقة موضعية|—
permethrin|Permethrin|بيرميثرين|derm|1|الجرب;القمل|حكة ولسع موضعي|يُعالَج جميع أفراد البيت معاً في الجرب
clotrimazole|Clotrimazole|كلوتريمازول|antifungal|1|فطريات الجلد والقدم;الفطريات المهبلية|تهيج موضعي|يُكمل العلاج أسبوعين بعد زوال الأعراض
miconazole|Miconazole|ميكونازول|antifungal|1|فطريات الجلد والفم|تهيج موضعي|جل الفم يتداخل مع الوارفارين
terbinafine|Terbinafine|تيربينافين|antifungal|1|فطريات الجلد والقدم;فطريات الأظافر (أقراص بوصفة)|تهيج موضعي;اضطراب هضمي مع الأقراص|الأقراص تحتاج وصفة ومتابعة وظائف الكبد
fluconazole|Fluconazole|فلوكونازول|antifungal|0|الفطريات المهبلية;فطريات الفم|غثيان;ألم بطن;صداع|يتداخل مع أدوية كثيرة;يُتجنب في الحمل
aciclovir|Aciclovir|أسيكلوفير|antifungal|1|قرحة الشفة (الهربس);الحزام الناري (أقراص بوصفة)|لسع موضعي;صداع وغثيان مع الأقراص|الكريم يُبدأ عند أول وخز;الأقراص بوصفة
escitalopram|Escitalopram|إسيتالوبرام|neuro|0|الاكتئاب;القلق|غثيان;أرق أو نعاس;ضعف جنسي|يحتاج أسابيع ليظهر أثره;لا يُوقف فجأة
sertraline|Sertraline|سيرترالين|neuro|0|الاكتئاب;القلق والوسواس|غثيان;إسهال;أرق|يحتاج أسابيع ليظهر أثره;لا يُوقف فجأة
fluoxetine|Fluoxetine|فلوكسيتين|neuro|0|الاكتئاب;الوسواس القهري|أرق;غثيان;قلق في البداية|يؤخذ صباحاً;لا يُوقف فجأة
lorazepam|Lorazepam|لورازيبام|neuro|0|القلق الحاد;الأرق قصير الأمد|نعاس;ضعف التركيز|يسبب الاعتياد: لأقصر مدة ممكنة;ممنوع مع الكحول
diazepam|Diazepam|ديازيبام|neuro|0|القلق;تشنج العضلات|نعاس;ضعف التركيز|يسبب الاعتياد;ممنوع مع الكحول
amitriptyline|Amitriptyline|أميتريبتيلين|neuro|0|ألم الأعصاب;الوقاية من الصداع النصفي;الاكتئاب|جفاف الفم;نعاس;إمساك|يؤخذ مساءً;بحذر مع أمراض القلب
carbamazepine|Carbamazepine|كاربامازيبين|neuro|0|الصرع;ألم العصب الخامس|دوخة;نعاس;طفح جلدي|يُراجع الطبيب فوراً عند طفح جلدي;يتداخل مع أدوية كثيرة
gabapentin|Gabapentin|غابابنتين|neuro|0|ألم الأعصاب;الصرع|نعاس;دوخة|تُرفع الجرعة تدريجياً;لا يُوقف فجأة
pregabalin|Pregabalin|بريغابالين|neuro|0|ألم الأعصاب;القلق العام|نعاس;دوخة;زيادة الوزن|قد يسبب الاعتياد;لا يُوقف فجأة
levothyroxine|Levothyroxine|ليفوثيروكسين|hormone|0|قصور الغدة الدرقية|خفقان وأرق عند زيادة الجرعة|يؤخذ على معدة فارغة قبل الفطور بنصف ساعة;يُفصل عن الحديد والكالسيوم 4 ساعات
prednisone|Prednisone|بريدنيزون|hormone|0|الالتهابات والحساسية الشديدة;أمراض المناعة|زيادة الشهية;ارتفاع السكر والضغط;أرق|لا يُوقف فجأة بعد استعمال طويل;يؤخذ بعد الأكل
prednisolone|Prednisolone|بريدنيزولون|hormone|0|نوبات الربو والحساسية;الالتهابات|زيادة الشهية;ارتفاع السكر;أرق|لا يُوقف فجأة بعد استعمال طويل;يؤخذ بعد الأكل
dexamethasone|Dexamethasone|ديكساميثازون|hormone|0|الالتهابات والحساسية الشديدة|ارتفاع السكر;أرق;احتباس سوائل|كورتيزون قوي: بإشراف طبي فقط
vitamin-d3|Vitamin D3 (Cholecalciferol)|فيتامين د3|vitamin|1|نقص فيتامين د;صحة العظام|نادرة بالجرعات المعتادة|الجرعات العالية تحتاج فحصاً ومتابعة
folic-acid|Folic acid|حمض الفوليك|vitamin|1|قبل الحمل وفي أشهره الأولى;فقر الدم بنقص الفولات|نادرة|—
iron|Iron (ferrous salts)|حديد|vitamin|1|فقر الدم بنقص الحديد|إمساك;براز داكن;ألم معدة|يُفصل عن الشاي والحليب;يُحفظ بعيداً عن الأطفال
vitamin-b12|Vitamin B12 (Cyanocobalamin)|فيتامين ب12|vitamin|1|نقص فيتامين ب12;فقر الدم|نادرة|—
calcium|Calcium carbonate|كربونات الكالسيوم|vitamin|1|نقص الكالسيوم;صحة العظام|إمساك;غازات|يُفصل عن أدوية الغدة والمضادات الحيوية
ceftriaxone|Ceftriaxone|سيفترياكسون|antibiotic|0|الالتهابات البكتيرية الشديدة;يُعطى حقناً|ألم مكان الحقن;إسهال;طفح|يُستخدم بحذر عند حساسية البنسلين;بإشراف طبي فقط
cefixime|Cefixime|سيفيكسيم|antibiotic|0|التهابات البول والحلق والأذن|إسهال;ألم بطن;غثيان|يُستخدم بحذر عند حساسية البنسلين
ondansetron|Ondansetron|أوندانسيترون|gi|0|الغثيان والقيء الشديد|صداع;إمساك|بحذر مع اضطراب نظم القلب
mebeverine|Mebeverine|ميبيفيرين|gi|0|تقلصات القولون العصبي|نادرة;طفح جلدي|يؤخذ قبل الأكل بثلث ساعة
mesalazine|Mesalazine|ميسالازين|gi|0|التهاب القولون التقرحي;داء كرون|صداع;ألم بطن;غثيان|تُراقب وظائف الكلى;يُتجنب عند حساسية الأسبرين
vildagliptin|Vildagliptin|فيلداغليبتين|diabetes|0|السكري من النوع الثاني|صداع;دوخة|تُراقب وظائف الكبد
dapagliflozin|Dapagliflozin|داباغليفلوزين|diabetes|0|السكري من النوع الثاني;قصور القلب والكلى|التهابات فطرية تناسلية;كثرة التبول|يُشرب ماء كافٍ;يُوقف مؤقتاً عند المرض الشديد أو قبل العمليات
liraglutide|Liraglutide|ليراغلوتايد|diabetes|0|السكري من النوع الثاني;إنقاص الوزن بجرعات خاصة|غثيان;إسهال;قلة الشهية|يُراجع الطبيب عند ألم بطن شديد;يُحفظ في الثلاجة
semaglutide|Semaglutide|سيماغلوتايد|diabetes|0|السكري من النوع الثاني;إنقاص الوزن بجرعات خاصة|غثيان;قيء;إمساك أو إسهال|حقنة أسبوعية;يُراجع الطبيب عند ألم بطن شديد
insulin-lispro|Insulin lispro|إنسولين ليسبرو|diabetes|0|إنسولين سريع المفعول مع الوجبات|هبوط السكر|يُحقن قبل الأكل مباشرة;يُحفظ في الثلاجة
nebivolol|Nebivolol|نيبيفولول|cardio|0|ارتفاع ضغط الدم;قصور القلب|صداع;دوخة;تعب|لا يُوقف فجأة;بحذر مع الربو
candesartan|Candesartan|كانديسارتان|cardio|0|ارتفاع ضغط الدم;قصور القلب|دوخة;ارتفاع البوتاسيوم|ممنوع في الحمل
telmisartan|Telmisartan|تيلميسارتان|cardio|0|ارتفاع ضغط الدم;حماية القلب|دوخة;ارتفاع البوتاسيوم|ممنوع في الحمل
nifedipine|Nifedipine|نيفيديبين|cardio|0|ارتفاع ضغط الدم;الذبحة الصدرية|تورم الكاحلين;صداع;احمرار الوجه|الأقراص ممتدة المفعول تُبلع كاملة;يُتجنب عصير الجريب فروت
amiodarone|Amiodarone|أميودارون|cardio|0|اضطراب نظم القلب|اضطراب الغدة الدرقية;حساسية من الشمس;تأثير على الرئة والكبد|يحتاج متابعة دورية للغدة والكبد والرئة;يتداخل مع أدوية كثيرة
ezetimibe|Ezetimibe|إيزيتيميب|lipid|0|خفض الكوليسترول، وحده أو مع الستاتين|ألم بطن;إسهال;تعب|—
dabigatran|Dabigatran|دابيغاتران|blood|0|منع الجلطات مع الرجفان الأذيني|نزف;عسر هضم|تُبلع الكبسولة كاملة;لا تُفوَّت الجرعات
tranexamic-acid|Tranexamic acid|حمض الترانيكساميك|blood|0|النزف الغزير، مثل غزارة الدورة الشهرية|غثيان;إسهال|يُتجنب عند وجود تاريخ جلطات
venlafaxine|Venlafaxine|فينلافاكسين|neuro|0|الاكتئاب;القلق|غثيان;تعرق;ارتفاع الضغط|لا يُوقف فجأة;يُراقب ضغط الدم
duloxetine|Duloxetine|دولوكسيتين|neuro|0|الاكتئاب;ألم الأعصاب السكري|غثيان;جفاف الفم;نعاس|لا يُوقف فجأة
paroxetine|Paroxetine|باروكسيتين|neuro|0|الاكتئاب;القلق والهلع|غثيان;نعاس;ضعف جنسي|لا يُوقف فجأة;يُتجنب في الحمل
quetiapine|Quetiapine|كويتيابين|neuro|0|الفصام;الاضطراب ثنائي القطب|نعاس;زيادة الوزن;دوخة عند الوقوف|يُراقب السكر والدهون;لا يُوقف فجأة
olanzapine|Olanzapine|أولانزابين|neuro|0|الفصام;الاضطراب ثنائي القطب|زيادة الوزن;نعاس;ارتفاع السكر|يُراقب الوزن والسكر والدهون
risperidone|Risperidone|ريسبيريدون|neuro|0|الفصام;الاضطراب ثنائي القطب|تململ وتيبّس;زيادة الوزن;نعاس|يُراجع الطبيب عند حركات لا إرادية
clonazepam|Clonazepam|كلونازيبام|neuro|0|الصرع;نوبات الهلع|نعاس;ضعف التركيز|يسبب الاعتياد;لا يُوقف فجأة;ممنوع مع الكحول
zolpidem|Zolpidem|زولبيديم|neuro|0|الأرق قصير الأمد|نعاس في اليوم التالي;دوخة|يؤخذ قبل النوم مباشرة;يسبب الاعتياد: لأقصر مدة ممكنة
methylphenidate|Methylphenidate|ميثيل فينيدات|neuro|0|اضطراب فرط الحركة وتشتت الانتباه|قلة الشهية;أرق;خفقان|دواء مراقَب: بوصفة خاصة ومتابعة طبية
levetiracetam|Levetiracetam|ليفيتيراسيتام|neuro|0|الصرع|نعاس;تغير في المزاج;دوخة|لا يُوقف فجأة
lamotrigine|Lamotrigine|لاموتريجين|neuro|0|الصرع;الاضطراب ثنائي القطب|صداع;دوخة;طفح جلدي|يُراجع الطبيب فوراً عند أي طفح جلدي;تُرفع الجرعة ببطء
valproate|Valproate (Valproic acid)|فالبروات|neuro|0|الصرع;الاضطراب ثنائي القطب|زيادة الوزن;رجفة;تساقط الشعر|ممنوع في الحمل: يسبب تشوهات للجنين;تُراقب وظائف الكبد
sumatriptan|Sumatriptan|سوماتريبتان|neuro|0|نوبة الصداع النصفي|ضغط في الصدر;وخز;دوخة|يُتجنب مع أمراض القلب وارتفاع الضغط غير المضبوط
betahistine|Betahistine|بيتاهيستين|neuro|0|الدوار وطنين الأذن (داء مينيير)|غثيان;صداع|يؤخذ مع الأكل;بحذر مع الربو وقرحة المعدة
ipratropium|Ipratropium|إبراتروبيوم|resp|0|توسيع القصبات في الربو والانسداد الرئوي|جفاف الفم;سعال|بحذر مع الغلوكوما وتضخم البروستاتا
tiotropium|Tiotropium|تيوتروبيوم|resp|0|علاج يومي للانسداد الرئوي المزمن|جفاف الفم;إمساك|ليس لنوبات ضيق النفس الحادة
mometasone|Mometasone (nasal)|موميتازون (بخاخ أنف)|allergy|0|حساسية الأنف;احتقان الأنف المزمن|جفاف الأنف;رعاف خفيف|يحتاج أياماً ليظهر أثره الكامل
levocetirizine|Levocetirizine|ليفوسيتيريزين|allergy|1|حساسية الأنف;الشرى|نعاس;جفاف الفم|قد يسبب النعاس
alendronate|Alendronate|أليندرونات|vitamin|0|هشاشة العظام|حرقة في المريء;ألم بطن|يؤخذ صباحاً على معدة فارغة مع كوب ماء كامل، مع البقاء جالساً أو واقفاً نصف ساعة
tamsulosin|Tamsulosin|تامسولوسين|urology|0|أعراض تضخم البروستاتا|دوخة عند الوقوف;اضطراب القذف|يُبلَّغ طبيب العيون قبل عملية الماء الأبيض
finasteride|Finasteride|فيناستيرايد|urology|0|تضخم البروستاتا|ضعف الرغبة الجنسية|لا تلمسه الحامل: يؤذي الجنين الذكر
sildenafil|Sildenafil|سيلدينافيل|urology|0|ضعف الانتصاب|صداع;احمرار الوجه;احتقان الأنف|ممنوع مع أدوية النترات للقلب
tadalafil|Tadalafil|تادالافيل|urology|0|ضعف الانتصاب;أعراض تضخم البروستاتا|صداع;ألم الظهر والعضلات|ممنوع مع أدوية النترات للقلب
`).map((l) => {
  const [id, en, ar, category, otc, uses, side, warn] = l.split('|')
  return { id, en, ar, category, otc: otc === '1', uses: list(uses), sideEffects: list(side), warnings: warn === '—' ? [] : list(warn), reviewed: false }
})

// en|ar|ingredientIds(+)|strength|form|company|flags   flags: L = made in Palestine, y/n/u = available in Palestine
const products = lines(`
Acamol|أكامول|paracetamol|500 mg|tab|Teva|y
Acamoli|أكامولي|paracetamol|125 mg/5 ml|syr|Teva|y
Dexamol|ديكسامول|paracetamol|500 mg|tab|Dexcel|y
Panadol|بنادول|paracetamol|500 mg|tab|Haleon|y
Otamol|أوتامول|paracetamol|500 mg|tab|Jerusalem Pharmaceuticals|Ly
Tylenol|تايلينول|paracetamol|500 mg|tab|Kenvue|u
Trufen|تروفين|ibuprofen|400 mg|tab|Birzeit Pharmaceutical|Ly
Nurofen|نوروفين|ibuprofen|200 mg|tab|Reckitt|y
Nurofen for Children|نوروفين للأطفال|ibuprofen|100 mg/5 ml|susp|Reckitt|y
Advil|أدفيل|ibuprofen|200 mg|cap|Haleon|y
Brufen|بروفين|ibuprofen|400 mg|tab|Abbott|u
Voltaren|فولتارين|diclofenac|50 mg|tab|Novartis|y
Voltaren Emulgel|فولتارين إمولجل|diclofenac|1%|gel|Haleon|y
Cataflam|كاتافلام|diclofenac|50 mg|tab|Novartis|u
Naxyn|ناكسين|naproxen|250 mg|tab|Teva|y
Naprosyn|نابروسين|naproxen|250 mg|tab||u
Optalgin|أوبتالجين|dipyrone|500 mg|tab|Teva|y
Optalgin Drops|أوبتالجين نقط|dipyrone|500 mg/ml|drops|Teva|y
Novalgin|نوفالجين|dipyrone|500 mg|tab|Sanofi|u
Etopan XL|إيتوبان|etodolac|400 mg|tab|Taro|y
Celebrex|سيليبريكس|celecoxib|200 mg|cap|Pfizer|y
Arcoxia|أركوكسيا|etoricoxib|90 mg|tab|MSD|y
Tramadex|ترامادكس|tramadol|50 mg|cap|Dexcel|y
Tramal|ترامال|tramadol|50 mg|cap|Grünenthal|u
Moxypen|موكسيبين|amoxicillin|500 mg|cap|Teva|y
Moxypen Forte|موكسيبين فورت|amoxicillin|250 mg/5 ml|susp|Teva|y
Amoxil|أموكسيل|amoxicillin|500 mg|cap|GSK|u
Augmentin|أوغمنتين|amoxicillin+clavulanic-acid|875/125 mg|tab|GSK|y
Augmentin Suspension|أوغمنتين معلّق|amoxicillin+clavulanic-acid|400/57 mg/5 ml|susp|GSK|y
Zinnat|زينات|cefuroxime|500 mg|tab|GSK|y
Ceforal|سيفورال|cephalexin|500 mg|tab|Teva|y
Keflex|كيفلكس|cephalexin|500 mg|cap||u
Azenil|أزينيل|azithromycin|250 mg|cap|Pfizer|y
Azenil Suspension|أزينيل معلّق|azithromycin|200 mg/5 ml|susp|Pfizer|y
Zithromax|زيثروماكس|azithromycin|500 mg|tab|Pfizer|u
Klacid|كلاسيد|clarithromycin|500 mg|tab|Abbott|y
Karin|كارين|clarithromycin|250 mg|tab|Dexcel|y
Ciprodex|سيبروديكس|ciprofloxacin|500 mg|tab|Dexcel|y
Ciproxin|سيبروكسين|ciprofloxacin|500 mg|tab|Bayer|u
Tavanic|تافانيك|levofloxacin|500 mg|tab|Sanofi|y
Doxylin|دوكسيلين|doxycycline|100 mg|tab|Dexcel|y
Vibramycin|فيبراميسين|doxycycline|100 mg|cap|Pfizer|u
Flagyl|فلاجيل|metronidazole|250 mg|tab|Sanofi|y
Macrodantin|ماكرودانتين|nitrofurantoin|100 mg|cap||u
Resprim|ريسبريم|cotrimoxazole|400/80 mg|tab|Teva|y
Resprim Forte|ريسبريم فورت|cotrimoxazole|800/160 mg|tab|Teva|y
Septrin|سبترين|cotrimoxazole|400/80 mg|tab||u
Norvasc|نورفاسك|amlodipine|5 mg|tab|Pfizer|y
Amlodipine Teva|أملوديبين تيفا|amlodipine|5 mg|tab|Teva|y
Amlow|أملو|amlodipine|5 mg|tab||y
Normiten|نورميتين|atenolol|50 mg|tab|Teva|y
Tenormin|تينورمين|atenolol|50 mg|tab|AstraZeneca|u
Concor|كونكور|bisoprolol|5 mg|tab|Merck|y
Cardiloc|كارديلوك|bisoprolol|5 mg|tab||y
Carvedexxon|كارفيديكسون|carvedilol|6.25 mg|tab|Dexcel|y
Dilatrend|ديلاترند|carvedilol|6.25 mg|tab|Roche|u
Enaladex|إنالاديكس|enalapril|10 mg|tab|Dexcel|y
Convertin|كونفرتين|enalapril|10 mg|tab||y
Tritace|تريتاس|ramipril|5 mg|tab|Sanofi|y
Ramipril Teva|راميبريل تيفا|ramipril|5 mg|tab|Teva|y
Ocsaar|أوكسار|losartan|50 mg|tab|MSD|y
Losardex|لوسارديكس|losartan|50 mg|tab|Dexcel|y
Cozaar|كوزار|losartan|50 mg|tab|MSD|u
Diovan|ديوفان|valsartan|80 mg|tab|Novartis|y
Vector|فيكتور|valsartan|80 mg|tab||y
Disothiazide|ديزوثيازيد|hydrochlorothiazide|25 mg|tab|Dexcel|y
Fusid|فوسيد|furosemide|40 mg|tab|Teva|y
Lasix|لازيكس|furosemide|40 mg|tab|Sanofi|u
Aldactone|ألداكتون|spironolactone|25 mg|tab|Pfizer|y
Spironolactone Teva|سبيرونولاكتون تيفا|spironolactone|25 mg|tab|Teva|y
Lipitor|ليبيتور|atorvastatin|20 mg|tab|Pfizer|y
Litorva|ليتورفا|atorvastatin|20 mg|tab|Dexcel|y
Atorvastatin Teva|أتورفاستاتين تيفا|atorvastatin|20 mg|tab|Teva|y
Simovil|سيموفيل|simvastatin|20 mg|tab|MSD|y
Simvacor|سيمفاكور|simvastatin|20 mg|tab||y
Zocor|زوكور|simvastatin|20 mg|tab|MSD|u
Crestor|كريستور|rosuvastatin|10 mg|tab|AstraZeneca|y
Micropirin|ميكروبيرين|aspirin|75 mg|tab|Dexcel|y
Cartia|كارتيا|aspirin|100 mg|tab||y
Aspirin Cardio|أسبرين كارديو|aspirin|100 mg|tab|Bayer|y
Aspirin|أسبرين|aspirin|500 mg|tab|Bayer|y
Plavix|بلافيكس|clopidogrel|75 mg|tab|Sanofi|y
Clopidexcel|كلوبيديكسل|clopidogrel|75 mg|tab|Dexcel|y
Coumadin|كومادين|warfarin|5 mg|tab|Taro|y
Clexane|كليكسان|enoxaparin|40 mg/0.4 ml|inj|Sanofi|y
Xarelto|زاريلتو|rivaroxaban|20 mg|tab|Bayer|y
Eliquis|إليكويس|apixaban|5 mg|tab|BMS / Pfizer|y
Glucophage|غلوكوفاج|metformin|850 mg|tab|Merck|y
Glucomin|غلوكومين|metformin|850 mg|tab|Dexcel|y
Metformin Teva|ميتفورمين تيفا|metformin|850 mg|tab|Teva|y
Gluben|غلوبين|glibenclamide|5 mg|tab||y
Daonil|داونيل|glibenclamide|5 mg|tab|Sanofi|u
Amaryl|أماريل|glimepiride|2 mg|tab|Sanofi|y
Januvia|جانوفيا|sitagliptin|100 mg|tab|MSD|y
Jardiance|جارديانس|empagliflozin|10 mg|tab|Boehringer Ingelheim|y
Lantus|لانتوس|insulin-glargine|100 units/ml|inj|Sanofi|y
Basaglar|باساغلار|insulin-glargine|100 units/ml|inj|Lilly|y
Toujeo|توجيو|insulin-glargine|300 units/ml|inj|Sanofi|y
NovoRapid|نوفورابيد|insulin-aspart|100 units/ml|inj|Novo Nordisk|y
Omepradex|أوميبراديكس|omeprazole|20 mg|tab|Dexcel|y
Losec|لوسيك|omeprazole|20 mg|cap|AstraZeneca|y
Omeprazole Teva|أوميبرازول تيفا|omeprazole|20 mg|cap|Teva|y
Nexium|نيكسيوم|esomeprazole|40 mg|tab|AstraZeneca|y
Controloc|كونترولوك|pantoprazole|40 mg|tab|Takeda|y
Lanton|لانتون|lansoprazole|30 mg|cap||y
Famotidine Teva|فاموتيدين تيفا|famotidine|40 mg|tab|Teva|y
Pepcid|بيبسيد|famotidine|20 mg|tab||u
Maalox|مالوكس|antacid||susp|Sanofi|y
Espumisan|إسبوميزان|simethicone|40 mg|cap|Berlin-Chemie|u
Imodium|إيموديوم|loperamide|2 mg|cap|Kenvue|y
Motilium|موتيليوم|domperidone|10 mg|tab|Janssen|y
Pramin|برامين|metoclopramide|10 mg|tab|Rafa|y
Primperan|بريمبران|metoclopramide|10 mg|tab|Sanofi|u
Buscopan|بوسكوبان|hyoscine|10 mg|tab|Sanofi|y
Laxadin|لاكسادين|bisacodyl|5 mg|tab|Teva|y
Dulcolax|دولكولاكس|bisacodyl|5 mg|tab|Sanofi|u
Avilac|أفيلاك|lactulose|670 mg/ml|syr||y
Duphalac|دوفالاك|lactulose|667 mg/ml|syr|Abbott|u
Allergyx|أليرجيكس|loratadine|10 mg|tab|Dexcel|y
Lorastine|لوراستين|loratadine|10 mg|tab||y
Clarityne|كلاريتين|loratadine|10 mg|tab|Bayer|u
Aerius|إيريوس|desloratadine|5 mg|tab|MSD|y
Histazine|هيستازين|cetirizine|10 mg|tab||y
Zyllergy|زيليرجي|cetirizine|10 mg|tab||y
Zyrtec|زيرتيك|cetirizine|10 mg|tab|UCB|u
Telfast|تلفاست|fexofenadine|180 mg|tab|Sanofi|y
Fenistil Drops|فينيستيل نقط|dimetindene|1 mg/ml|drops|Haleon|y
Fenistil Gel|فينيستيل جل|dimetindene|0.1%|gel|Haleon|y
Ventolin|فنتولين|salbutamol|100 mcg/dose|inh|GSK|y
Budicort|بوديكورت|budesonide|200 mcg/dose|inh|AstraZeneca|y
Pulmicort|بولميكورت|budesonide|200 mcg/dose|inh|AstraZeneca|u
Symbicort|سيمبيكورت|budesonide+formoterol|160/4.5 mcg/dose|inh|AstraZeneca|y
Seretide|سيريتايد|fluticasone+salmeterol|250/50 mcg/dose|inh|GSK|y
Singulair|سينغولير|montelukast|10 mg|tab|MSD|y
Montelukast Teva|مونتيلوكاست تيفا|montelukast|10 mg|tab|Teva|y
Otrivin|أوتريفين|xylometazoline|0.1%|spray|Haleon|y
Bisolvon|بيسولفون|bromhexine|8 mg|tab|Sanofi|u
Hydroagisten|هيدروأجيستن|clotrimazole+hydrocortisone|1% + 1%|cream|Perrigo|y
Betnovate|بيتنوفيت|betamethasone|0.1%|cream|GSK|y
Betacorten|بيتاكورتن|betamethasone|0.1%|cream|Trima|y
Fucidin|فيوسيدين|fusidic-acid|2%|cream|LEO Pharma|y
Bactroban|باكتروبان|mupirocin|2%|oint|GSK|y
Lyclear|ليكلير|permethrin|5%|cream||u
Agisten|أجيستن|clotrimazole|1%|cream|Perrigo|y
Canesten|كانستن|clotrimazole|1%|cream|Bayer|y
Daktarin|دكتارين|miconazole|2%|cream|Janssen|y
Lamisil Cream|لاميزيل كريم|terbinafine|1%|cream|Haleon|y
Lamisil|لاميزيل|terbinafine|250 mg|tab|Novartis|y
Triflucan|تريفلوكان|fluconazole|150 mg|cap|Pfizer|y
Diflucan|ديفلوكان|fluconazole|150 mg|cap|Pfizer|u
Zovirax Cream|زوفيراكس كريم|aciclovir|5%|cream|GSK|y
Zovirax|زوفيراكس|aciclovir|200 mg|tab|GSK|u
Cipralex|سيبرالكس|escitalopram|10 mg|tab|Lundbeck|y
Esto|إستو|escitalopram|10 mg|tab||y
Lustral|لوسترال|sertraline|50 mg|tab|Pfizer|y
Zoloft|زولوفت|sertraline|50 mg|tab|Pfizer|u
Prozac|بروزاك|fluoxetine|20 mg|cap|Lilly|y
Flutine|فلوتين|fluoxetine|20 mg|cap|Teva|y
Lorivan|لوريفان|lorazepam|1 mg|tab|Dexcel|y
Ativan|أتيفان|lorazepam|1 mg|tab||u
Assival|أسيفال|diazepam|5 mg|tab|Teva|y
Valium|فاليوم|diazepam|5 mg|tab|Roche|u
Elatrol|إيلاترول|amitriptyline|25 mg|tab|Teva|y
Elatrolet|إيلاتروليت|amitriptyline|10 mg|tab|Teva|y
Tegretol|تيغريتول|carbamazepine|200 mg|tab|Novartis|y
Teril|تيريل|carbamazepine|200 mg|tab|Taro|y
Neurontin|نيورونتين|gabapentin|300 mg|cap|Pfizer|y
Lyrica|ليريكا|pregabalin|75 mg|cap|Pfizer|y
Eltroxin|إلتروكسين|levothyroxine|100 mcg|tab||y
Euthyrox|يوثيروكس|levothyroxine|100 mcg|tab|Merck|y
Prednisone Teva|بريدنيزون تيفا|prednisone|5 mg|tab|Teva|y
Danalone|دانالون|prednisolone|15 mg/5 ml|syr||y
Dexacort|ديكساكورت|dexamethasone|4 mg/ml|inj|Teva|y
Bedodeka|بيدوديكا|vitamin-b12|1000 mcg/ml|inj|Teva|y
Ferrograd C|فيروغراد سي|iron|105 mg|tab|Abbott|u
Caltrate|كالترات|calcium|600 mg|tab||u
Adex|أديكس|ibuprofen|200 mg|tab|Dexcel|y
Paramol Infant|بارامول للرضع|paracetamol||drops|Beit Jala Pharmaceutical|Ly
Amoxicare|أموكسيكير|amoxicillin||cap|Pharmacare|Ly
Ciprocare|سيبروكير|ciprofloxacin||tab|Pharmacare|Ly
Klaricare|كلاريكير|clarithromycin||tab|Pharmacare|Ly
Fluoxicare|فلوكسيكير|fluoxetine||cap|Pharmacare|Ly
Rocephin|روسيفين|ceftriaxone|1 g|inj|Roche|y
Suprax|سوبراكس|cefixime|400 mg|cap||u
Zofran|زوفران|ondansetron|4 mg|tab|Novartis|y
Duspatalin|دوسباتالين|mebeverine|135 mg|tab|Abbott|u
Colotal|كولوتال|mebeverine|135 mg|tab||y
Pentasa|بنتاسا|mesalazine|500 mg|tab|Ferring|y
Rafassal|رافاسال|mesalazine|500 mg|tab|Rafa|y
Galvus|غالفوس|vildagliptin|50 mg|tab|Novartis|y
Janumet|جانوميت|sitagliptin+metformin|50/850 mg|tab|MSD|y
Forxiga|فورسيغا|dapagliflozin|10 mg|tab|AstraZeneca|y
Victoza|فيكتوزا|liraglutide|6 mg/ml|inj|Novo Nordisk|y
Ozempic|أوزمبيك|semaglutide|1 mg/dose|inj|Novo Nordisk|y
Humalog|هيومالوغ|insulin-lispro|100 units/ml|inj|Lilly|y
Nebilet|نيبيليت|nebivolol|5 mg|tab|Menarini|y
Atacand|أتاكاند|candesartan|8 mg|tab|AstraZeneca|y
Micardis|ميكارديس|telmisartan|40 mg|tab|Boehringer Ingelheim|y
Osmo-Adalat|أوزمو أدالات|nifedipine|30 mg|tab|Bayer|y
Procor|بروكور|amiodarone|200 mg|tab||y
Cordarone|كوردارون|amiodarone|200 mg|tab|Sanofi|u
Ezetrol|إيزيترول|ezetimibe|10 mg|tab|MSD|y
Pradaxa|براداكسا|dabigatran|150 mg|cap|Boehringer Ingelheim|y
Hexakapron|هيكساكابرون|tranexamic-acid|500 mg|tab|Teva|y
Efexor XR|إيفكسور|venlafaxine|75 mg|cap|Pfizer|y
Viepax|فيباكس|venlafaxine|75 mg|tab|Dexcel|y
Cymbalta|سيمبالتا|duloxetine|60 mg|cap|Lilly|y
Seroxat|سيروكسات|paroxetine|20 mg|tab|GSK|y
Paxxet|باكسيت|paroxetine|20 mg|tab||y
Seroquel|سيروكويل|quetiapine|100 mg|tab|AstraZeneca|y
Zyprexa|زيبريكسا|olanzapine|10 mg|tab|Lilly|y
Risperdal|ريسبردال|risperidone|2 mg|tab|Janssen|y
Clonex|كلونكس|clonazepam|0.5 mg|tab|Teva|y
Rivotril|ريفوتريل|clonazepam|0.5 mg|tab|Roche|y
Stilnox|ستيلنوكس|zolpidem|10 mg|tab|Sanofi|y
Zodorm|زودورم|zolpidem|10 mg|tab||y
Ritalin|ريتالين|methylphenidate|10 mg|tab|Novartis|y
Keppra|كيبرا|levetiracetam|500 mg|tab|UCB|y
Lamictal|لاميكتال|lamotrigine|100 mg|tab|GSK|y
Depalept|ديباليبت|valproate|200 mg|tab||y
Depakine|ديباكين|valproate|200 mg|tab|Sanofi|u
Imitrex|إيميتركس|sumatriptan|50 mg|tab|GSK|y
Betaserc|بيتاسيرك|betahistine|16 mg|tab|Abbott|u
Agiserc|أجيسيرك|betahistine|16 mg|tab|Perrigo|y
Aerovent|إيروفنت|ipratropium|20 mcg/dose|inh|Teva|y
Spiriva|سبيريفا|tiotropium|18 mcg|inh|Boehringer Ingelheim|y
Nasonex|نازونكس|mometasone|50 mcg/dose|spray|MSD|y
Flixonase|فليكسوناز|fluticasone|50 mcg/dose|spray|GSK|y
Xyzal|زايزال|levocetirizine|5 mg|tab|UCB|u
Fosalan|فوسالان|alendronate|70 mg|tab|MSD|y
Omnic|أومنيك|tamsulosin|0.4 mg|cap|Astellas|y
Proscar|بروسكار|finasteride|5 mg|tab|MSD|y
Viagra|فياغرا|sildenafil|50 mg|tab|Pfizer|y
Cialis|سياليس|tadalafil|20 mg|tab|Lilly|y
`).map((l) => {
  const [en, ar, ings, strength, form, company, flags] = l.split('|')
  const id = (en + (strength ? '-' + strength : '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const p = { id, en, ar, ingredientIds: ings.split('+'), strength, form }
  if (company) p.company = company
  if (flags.includes('L')) p.madeIn = 'PS'
  p.availability = { PS: flags.includes('y') ? 'yes' : flags.includes('n') ? 'no' : 'unknown' }
  p.reviewed = false
  return p
})

// id|ar|area|otc ingredient ids|advice|redFlags
const symptoms = lines(`
headache|صداع|head|paracetamol+ibuprofen|اشرب ماء كافياً;ارتح في مكان هادئ قليل الضوء;نظّم نومك ووجباتك|صداع مفاجئ وشديد جداً لم تعرف مثله;صداع مع حرارة وتيبّس في الرقبة;صداع بعد ضربة على الرأس;صداع مع ضعف أو خدر أو اضطراب في الكلام أو النظر
fever|حرارة|general|paracetamol+ibuprofen|اشرب سوائل كثيرة;خفّف الملابس والأغطية;ارتح|حرارة عند رضيع دون 3 أشهر;حرارة فوق 39.5 أو تستمر أكثر من 3 أيام;حرارة مع طفح جلدي أو تيبّس الرقبة أو ضيق نفس;خمول شديد أو صعوبة في الإيقاظ
sore-throat|ألم الحلق|head|paracetamol+ibuprofen|مشروبات دافئة وعسل (ليس للرضع دون سنة);غرغرة بماء وملح;راحة الصوت|صعوبة في البلع أو التنفس أو سيلان اللعاب;حرارة عالية تستمر أكثر من 3 أيام;تورم واضح في جهة واحدة من الرقبة
blocked-nose|احتقان وسيلان الأنف|head|xylometazoline+loratadine+cetirizine|محلول ملحي للأنف;استنشاق البخار;شرب السوائل|يستمر أكثر من 10 أيام;ألم شديد في الوجه مع حرارة;إفراز دموي متكرر
wet-cough|سعال مع بلغم|chest|bromhexine|اشرب سوائل دافئة;تجنّب الدخان;ارفع رأسك عند النوم|سعال يستمر أكثر من 3 أسابيع;بلغم فيه دم;ضيق نفس أو صفير;حرارة عالية مع ألم في الصدر
heartburn|حرقة المعدة|stomach|antacid+famotidine|وجبات صغيرة;لا تستلقِ بعد الأكل مباشرة;قلّل القهوة والدهون والتوابل|صعوبة أو ألم في البلع;قيء دموي أو براز أسود;نقص وزن غير مبرَّر;ألم في الصدر يمتد للذراع أو الفك
bloating|غازات وانتفاخ|stomach|simethicone|كُل ببطء;قلّل المشروبات الغازية والبقول;امشِ بعد الأكل|انتفاخ مع ألم شديد أو قيء متكرر;انتفاخ مستمر مع نقص وزن;توقف خروج البراز والغازات
diarrhea|إسهال|stomach|loperamide|عوّض السوائل والأملاح بمحلول الإرواء;كُل أرزاً وموزاً وخبزاً محمّصاً;اغسل يديك جيداً|دم في البراز أو حرارة عالية;علامات جفاف: عطش شديد وقلة تبول ودوخة;يستمر أكثر من يومين عند الكبار أو يوم عند الأطفال;إسهال عند رضيع
constipation|إمساك|stomach|lactulose+bisacodyl|زد الماء والألياف (خضار، فواكه، حبوب كاملة);تحرّك وامشِ يومياً;لا تؤجل الذهاب للحمام|إمساك مع ألم شديد أو قيء;دم في البراز;إمساك جديد يستمر أكثر من أسبوعين;نقص وزن غير مبرَّر
abdominal-cramps|مغص وتقلصات|stomach|hyoscine+paracetamol|كمادة دافئة على البطن;مشروبات دافئة;وجبات خفيفة|ألم شديد يتركز أسفل يمين البطن;ألم مع حرارة أو قيء مستمر;بطن متصلب ومؤلم عند اللمس;ألم عند حامل
period-pain|آلام الدورة الشهرية|stomach|ibuprofen+paracetamol|كمادة دافئة أسفل البطن;حركة خفيفة ومشي;مشروبات دافئة|ألم شديد يمنع الأنشطة اليومية كل شهر;نزف غزير جداً أو بين الدورات;ألم جديد مختلف عن المعتاد
allergy|حساسية وحكة وشرى|skin|loratadine+cetirizine+fexofenadine+dimetindene|تجنّب المسبِّب إن عُرف;كمادات باردة;ملابس قطنية واسعة|تورم الشفتين أو اللسان أو الوجه;ضيق نفس أو صفير;دوخة شديدة أو إغماء — اتصل بالإسعاف فوراً
athletes-foot|فطريات القدم|skin|clotrimazole+terbinafine+miconazole|جفّف بين الأصابع جيداً;جوارب قطنية تُبدَّل يومياً;لا تشارك المناشف والأحذية|عند مريض السكري;احمرار وتورم ينتشر مع ألم أو حرارة;لا تحسّن بعد أسبوعين من العلاج
cold-sore|قرحة الشفة (الهربس)|skin|aciclovir|ابدأ الكريم عند أول وخز;لا تلمس القرحة واغسل يديك;لا تشارك الأكواب والمناشف|قرحة قرب العين;قرح منتشرة أو متكررة كثيراً;عند ضعف المناعة أو عند رضيع
insect-bite|لدغات الحشرات|skin|dimetindene+hydrocortisone+loratadine|اغسل المكان بماء وصابون;كمادة باردة;لا تحكّ|تورم الوجه أو صعوبة تنفس بعد اللدغة — اتصل بالإسعاف;احمرار يتسع مع حرارة;لدغة عقرب أو أفعى
`).map((l) => {
  const [id, ar, area, ings, advice, redFlags] = l.split('|')
  return { id, ar, area, ingredientIds: ings.split('+'), advice: list(advice), redFlags: list(redFlags), reviewed: false }
})

out('categories', categories)
out('ingredients', ingredients)
out('products', products)
out('symptoms', symptoms)
console.log({ categories: categories.length, ingredients: ingredients.length, products: products.length, symptoms: symptoms.length })
