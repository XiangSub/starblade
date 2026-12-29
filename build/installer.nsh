; electron-builder 打包 Windows 安装包时会自动带上这个文件。
; 安装位置由玩家自己选（package.json 的 nsis 段）。这里固定装给当前用户，跳过「所有用户」那一页：
; 装成全员版需要管理员权限，游戏退出时的静默更新就会失败。
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
