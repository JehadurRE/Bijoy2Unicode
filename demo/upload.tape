# A real Bijoy .docx uploaded into the web app and converted in the browser.
# The fixture is a small SutonnyMJ document (Avgvi †mvbvi evsjv / Kg©KZ©vi
# plus an English Calibri line that must stay untouched).
# Record from the repo root:
#   npm --prefix bijoy2unicode-app install
#   npm --prefix bijoy2unicode-app run build
#   npx rolltape@0.4.0 run demo/upload.tape --serve "npm --prefix bijoy2unicode-app run start -- -p 4175 -H 127.0.0.1"
Output docs/upload-demo.gif docs/upload-demo.png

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
Caption "Convert a Bijoy .docx in your browser" 1500ms
Scroll down 650
Sleep 700ms
Caption "Pick a legacy Bijoy document" 1400ms
Hover "Choose a file"
Sleep 600ms
Upload "input[type=file]" fixtures/bijoy-sample.docx
Wait "Conversion complete."
Wait "bijoy-sample-unicode.docx"
Sleep 600ms
Caption "Converted on your device — nothing is uploaded" 1700ms
Hover "Download"
Sleep 800ms
Screenshot
Caption "আমার সোনার বাংলা — কর্মকর্তার" 1800ms
Sleep 400ms
