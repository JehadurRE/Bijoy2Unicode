# Bijoy text typed into the live preview, converted to Unicode Bengali.
# Record from the repo root:
#   npm --prefix bijoy2unicode-app install
#   npm --prefix bijoy2unicode-app run build
#   npx rolltape@0.2.1 run demo/demo.tape --serve "npm --prefix bijoy2unicode-app run start -- -p 4175 -H 127.0.0.1"
Output docs/demo.gif docs/demo.png

Set Viewport 1104x800
Set Fps 12
Set Theme light
Set Locale en
Set Padding 40
Set WindowFrame browser
Set Cursor smooth
Set AutoZoom false
Set CaptionStyle lower-third
Set MaxGifSize 4MB

Goto http://127.0.0.1:4175/
Wait "Bijoy to Unicode Converter"
Sleep 500ms
Caption "Bijoy to Unicode, right in your browser" 1500ms
Scroll down 650
Sleep 700ms
Caption "Files convert on your device — nothing is uploaded" 1500ms
Click "Try a quick text preview ↓"
Sleep 700ms
Scroll down 150
Sleep 600ms
Caption "Paste legacy Bijoy / Sutonny MJ text" 1300ms
Click "textarea:not([readonly])"
Type "textarea:not([readonly])" "Avgvi †mvbvi evsjv" 55ms
Key Enter
Type "textarea:not([readonly])" "Kg©KZ©vi" 55ms
Wait "আমার সোনার বাংলা"
Sleep 500ms
Caption "Unicode Bengali appears as you type" 1800ms
Hover "textarea[readonly]"
Sleep 1500ms
Screenshot
Caption "আমার সোনার বাংলা — কর্মকর্তার" 1700ms
Sleep 400ms
