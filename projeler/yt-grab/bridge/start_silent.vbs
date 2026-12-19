' YT Grab köprüsünü pencere açmadan başlatır.
' Bu dosya server.py ile aynı klasörde durmalı. Python'un PATH'te olması yeterli.
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "pythonw """ & dir & "\server.py""", 0, False
