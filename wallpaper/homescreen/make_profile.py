# Builds an iOS configuration profile (.mobileconfig) that adds all the
# concrete-style icons to the home screen in one install (Web Clips that open
# each app through its URL scheme).
import plistlib, uuid, io, sys
from PIL import Image

OUT = sys.argv[1]
# (icon file, colourway, label, url)
CLIPS = [
    ('whatsapp',  'grey',   'واتساب',    'whatsapp://'),
    ('snapchat',  'yellow', 'سناب',      'snapchat://'),
    ('instagram', 'grey',   'انستقرام',  'instagram://'),
    ('tiktok',    'black',  'تيك توك',   'snssdk1233://'),
    ('youtube',   'black',  'يوتيوب',    'youtube://'),
    ('x',         'grey',   'إكس',       'twitter://'),
    ('photos',    'yellow', 'الصور',     'photos-redirect://'),
    ('notes',     'grey',   'الملاحظات', 'mobilenotes://'),
    ('calendar',  'yellow', 'التقويم',   'calshow://'),
    ('maps',      'grey',   'الخرائط',   'maps://'),
    ('clock',     'black',  'الساعة',    'clock-alarm://'),
    ('music',     'grey',   'الموسيقى',  'music://'),
    ('appstore',  'yellow', 'آب ستور',   'itms-apps://'),
    ('settings',  'black',  'الإعدادات', 'App-prefs:'),
    ('messages',  'grey',   'الرسائل',   'sms:'),
    ('phone',     'black',  'الهاتف',    'mobilephone://'),
    ('safari',    'yellow', 'سفاري',     'https://www.google.com'),
]

def icon(name, style):
    im = Image.open(f'out/icons-{style}/{name}.png').convert('RGB').resize((180, 180), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()

payloads = []
for name, style, label, url in CLIPS:
    u = str(uuid.uuid4()).upper()
    payloads.append({
        'PayloadType': 'com.apple.webClip.managed', 'PayloadVersion': 1,
        'PayloadIdentifier': f'local.concrete.icons.{name}', 'PayloadUUID': u,
        'PayloadDisplayName': label, 'Label': label, 'URL': url, 'Icon': icon(name, style),
        'IsRemovable': True, 'FullScreen': False, 'Precomposed': True,
    })
profile = {
    'PayloadType': 'Configuration', 'PayloadVersion': 1,
    'PayloadIdentifier': 'local.concrete.icons', 'PayloadUUID': str(uuid.uuid4()).upper(),
    'PayloadDisplayName': 'أيقونات الإسمنت', 'PayloadOrganization': 'خلفيات تحفيزية',
    'PayloadDescription': 'يضيف أيقونات بستايل الإسمنت للشاشة الرئيسية. تقدر تحذفه أي وقت من الإعدادات ← عام ← إدارة VPN والأجهزة.',
    'PayloadRemovalDisallowed': False, 'PayloadContent': payloads,
}
with open(OUT, 'wb') as f: plistlib.dump(profile, f, fmt=plistlib.FMT_XML)
print(len(payloads), 'icons')
