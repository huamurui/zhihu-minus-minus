#!/bin/zsh
# 使用 Xcode 自动签名的临时空应用为本项目的单应用 IPA 获取开发描述文件。
set -euo pipefail
setopt null_glob
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
die() { print -u2 -r -- "$*"; exit 1; }
usage() {
  echo "用法: scripts/sign-ios-ipa.sh [--sign-only] <未签名.ipa> [输出.ipa]"
  echo "默认重签并安装到所选真机。--sign-only 仅生成签名包。"
}
install_app=yes
if [[ ${1:-} == --help ]]; then usage; exit 0; fi
if [[ ${1:-} == --sign-only ]]; then install_app=no; shift; fi
if (( $# < 1 || $# > 2 )); then usage; exit 2; fi
input=${1:a}
output=${2:-${input%.ipa}-signed.ipa}
output=${output:a}
[[ -f $input && $input == *.ipa ]] || die "请提供 IPA 文件"
[[ $output == *.ipa && ! -e $output && ! -L $output && -d ${output:h} ]] || die "输出路径无效或已存在: $output"
work=$(mktemp -d "${TMPDIR:-/tmp}/zhihu-sign.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cd "$work"
xcrun --sdk iphoneos --show-sdk-path >/dev/null
# 只接受普通文件和目录，避免修改指向解包目录外的签名目标。
unzip -Z1 "$input" > entries
if grep -Eq '(^/|(^|/)\.\.(/|$)|\\)' entries; then die "IPA 包含非法路径"; fi
unzip -qq "$input" 'Payload/*'
[[ -z $(find Payload -type l -print -quit) ]] || die "不支持含符号链接的 IPA"
apps=(Payload/*.app(/))
(( ${#apps} == 1 )) || die "需要单个主应用"
app=$apps[1]
[[ -z $(find "$app" -mindepth 1 \( -name '*.appex' -o -name '*.app' \) -print -quit) ]] || die "暂不支持扩展或嵌套应用"
original=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
print -r -- "原 Bundle ID: $original"

# 用 SHA-1 指纹关联钥匙串身份，避免同名证书选错团队。
security find-identity -v -p codesigning > identities
security find-certificate -a -c 'Apple Development' -p |
  awk '/BEGIN CERTIFICATE/{n++} n{print > ("cert-" n ".pem")}'
typeset -a choices teams hashes
for cert in cert-*.pem; do
  hash=$(openssl x509 -in "$cert" -noout -fingerprint -sha1 | cut -d= -f2 | tr -d :)
  grep -Fq "$hash" identities || continue
  subject=$(openssl x509 -in "$cert" -noout -subject -nameopt sep_multiline,utf8)
  team=$(sed -n 's/^ *OU=//p' <<< "$subject")
  org=$(sed -n 's/^ *O=//p' <<< "$subject")
  cn=$(sed -n 's/^ *CN=//p' <<< "$subject")
  [[ $team =~ ^[A-Z0-9]{10}$ && $cn == 'Apple Development:'* ]] || continue
  (( ${hashes[(I)$hash]} )) && continue
  choices+=("$org ($team) · $cn [${hash[1,8]}]")
  teams+=("$team")
  hashes+=("$hash")
done
(( ${#choices} )) || die "未找到 Apple Development 身份，请在 Xcode → Settings → Apple Accounts → Manage Certificates 创建开发证书。"
choose() {
  local i
  for (( i=1; i<=${#choices}; i++ )); do print -r -- "$i) $choices[i]"; done
  read -r "pick?$1（输入编号）: " || exit 1
  [[ $pick == <1-> && $pick -le ${#choices} ]] || die "编号无效"
}
choose "选择组织和签名身份"
team=$teams[pick]
hash=$hashes[pick]
choices=()
typeset -a devices
echo "正在查找可用真机…"
xcrun xcdevice list --timeout 5 > devices.json
plutil -convert xml1 -o devices.plist devices.json
field() { plutil -extract "$i.$1" raw devices.plist 2>/dev/null; }
i=0
while plutil -extract "$i" xml1 -o - devices.plist >/dev/null 2>/dev/null; do
  if [[ $(field platform) == com.apple.platform.iphoneos && $(field available) == true && $(field simulator) == false ]]; then
    udid=$(field identifier)
    devices+=("$udid")
    choices+=("$(field name) · $(field modelName) · $udid")
  fi
  (( ++i ))
done
(( ${#devices} )) || die "未找到可用 iOS 真机，请解锁、信任电脑并在 Xcode 中确认设备可用。"
choose "选择设备"
udid=$devices[pick]
default_id="com.local.${team:l}.ZhihuMinusMinus"
read -r "bundle?Bundle ID（回车使用 $default_id）: "
bundle=${bundle:-$default_id}
[[ $bundle =~ ^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$ ]] || die "Bundle ID 格式无效"
echo "Xcode 将为 $team / $bundle 自动签名，必要时向 Apple 注册设备和 App ID。"
mkdir Seed.xcodeproj
echo 'int main(void) { return 0; }' > main.c
cat > Seed.xcodeproj/project.pbxproj <<'PBX'
// !$*UTF8*$!
{
 archiveVersion = 1;
 objectVersion = 56;
 objects = {
  A1 = {isa = PBXProject; buildConfigurationList = A2; compatibilityVersion = "Xcode 14.0"; mainGroup = A3; targets = (A4,); };
  A2 = {isa = XCConfigurationList; buildConfigurations = (A5,); defaultConfigurationName = Debug; };
  A3 = {isa = PBXGroup; children = (A6,A7,); sourceTree = "<group>"; };
  A4 = {isa = PBXNativeTarget; name = Seed; buildConfigurationList = A8; buildPhases = (A9,); productReference = A7; productType = "com.apple.product-type.application"; };
  A5 = {isa = XCBuildConfiguration; name = Debug; buildSettings = {SDKROOT = iphoneos; SUPPORTED_PLATFORMS = iphoneos; ALWAYS_SEARCH_USER_PATHS = NO; IPHONEOS_DEPLOYMENT_TARGET = 16.4; }; };
  A6 = {isa = PBXFileReference; path = main.c; lastKnownFileType = sourcecode.c.c; sourceTree = "<group>"; };
  A7 = {isa = PBXFileReference; path = Seed.app; explicitFileType = wrapper.application; sourceTree = BUILT_PRODUCTS_DIR; };
  A8 = {isa = XCConfigurationList; buildConfigurations = (B1,); defaultConfigurationName = Debug; };
  A9 = {isa = PBXSourcesBuildPhase; files = (B2,); };
  B1 = {isa = XCBuildConfiguration; name = Debug; buildSettings = {PRODUCT_NAME = Seed; GENERATE_INFOPLIST_FILE = YES; CODE_SIGN_STYLE = Automatic; }; };
  B2 = {isa = PBXBuildFile; fileRef = A6; };
 };
 rootObject = A1;
}
PBX
xcodebuild -quiet -project Seed.xcodeproj -scheme Seed -configuration Debug \
  -destination "platform=iOS,id=$udid" -derivedDataPath "$work/build" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM="$team" PRODUCT_BUNDLE_IDENTIFIER="$bundle" build
seed=build/Build/Products/Debug-iphoneos/Seed.app
profile=$seed/embedded.mobileprovision
security cms -D -i "$profile" -o profile.plist
i=0
while data=$(plutil -extract "DeveloperCertificates.$i" raw profile.plist 2>/dev/null); do
  fingerprint=$(print -rn -- "$data" | base64 -D | shasum -a 1 | cut -d' ' -f1)
  [[ ${fingerprint:u} == $hash ]] && break
  (( ++i ))
done
[[ ${fingerprint:-} == ${hash:l} ]] || die "Xcode 生成的描述文件不包含所选证书，请选择该团队的其他开发证书。"
# 新版 codesign 默认输出可读的 [Dict] 文本，重签需要 XML plist。
codesign -d --entitlements - --xml "$seed" > entitlements.plist
plutil -lint -s entitlements.plist || die "无法从临时应用提取有效的签名权限文件"
app_id=$(plutil -extract application-identifier raw entitlements.plist) || die "签名权限缺少 application-identifier"
[[ $app_id == *."$bundle" ]] || die "临时应用的签名权限与目标 Bundle ID 不匹配"
plutil -replace CFBundleIdentifier -string "$bundle" "$app/Info.plist"
cp "$profile" "$app/embedded.mobileprovision"
for item in "$app"/Frameworks/*.{framework,dylib}; do
  codesign --force --sign "$hash" --timestamp=none "$item"
done
codesign --force --sign "$hash" --timestamp=none --entitlements entitlements.plist "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent --norsrc Payload signed.ipa
cp -n signed.ipa "$output"
print -r -- "已生成 $output"
if [[ $install_app == yes ]]; then
  xcrun devicectl device install app --device "$udid" "$work/$app"
fi
