; Inno Setup Script for Zemen POS
; Generates a professional Windows installer packaging zemen-pos.exe,
; granting full write permissions so db.sqlite3 and media/ persist next to the executable.

#define MyAppName "Zemen POS"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Zemen POS Hospitality Systems"
#define MyAppURL "https://github.com/your-username/cafe_pos"
#define MyAppExeName "zemen-pos.exe"

[Setup]
AppId={{D9B2F84C-11E3-4F05-8A2F-9C3E2F807B2C}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir=..\installer_output
OutputBaseFilename=ZemenPOS-Setup
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64
DisableDirPage=no
DisableProgramGroupPage=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Dirs]
; Ensure full write permissions on the installation directory so db.sqlite3 and media persist
Name: "{app}"; Permissions: users-full
Name: "{app}\media"; Permissions: users-full; Flags: uninsneveruninstall
Name: "{app}\media\products"; Permissions: users-full; Flags: uninsneveruninstall
Name: "{app}\media\settings"; Permissions: users-full; Flags: uninsneveruninstall

[Files]
; Main executable compiled by Nuitka
Source: "..\build_output\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion
; Bundled mobile QR activator tool
Source: "..\activator\*"; DestDir: "{app}\activator"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent