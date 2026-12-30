#!/usr/bin/env python3
"""App Store Connect checks for #1110. Reads KEY_ID, ISSUER_ID and KEY_P8 from the
environment, never prints them. Exit 0 ok, 1 a request failed, 2 cannot test."""
import base64, json, os, re, subprocess, sys, time, urllib.request, urllib.error
import jwt

BUNDLE = os.environ.get("IOS_BUNDLE_ID", "io.github.choganhq.chogan.ios")
API = "https://api.appstoreconnect.apple.com"


def token():
    need = [k for k in ("KEY_ID", "ISSUER_ID", "KEY_P8") if not os.environ.get(k)]
    if need:
        print("missing environment: " + ", ".join(need))
        sys.exit(2)
    now = int(time.time())
    return jwt.encode(
        {"iss": os.environ["ISSUER_ID"], "iat": now, "exp": now + 600, "aud": "appstoreconnect-v1"},
        os.environ["KEY_P8"],
        algorithm="ES256",
        headers={"kid": os.environ["KEY_ID"], "typ": "JWT"},
    )


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None)
    req.add_header("Authorization", "Bearer " + token())
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def show(label, status, data):
    print(f"{label}: HTTP {status}")
    for err in data.get("errors", []):
        print("  error:", err.get("code"), err.get("title"), "-", err.get("detail"))


def bundles():
    s, d = call("GET", "/v1/bundleIds?limit=200")
    show("bundle ids", s, d)
    return s, [b["attributes"]["identifier"] for b in d.get("data", [])]


def sign(outdir):
    """Makes a distribution certificate and an App Store profile for the bundle id, because the
    key's role cannot use Xcode's cloud signing (#1110). Writes key.pem, dist.cer and
    app.mobileprovision into outdir and ids.json for cleanup. A run makes its own and removes
    them afterwards, so no private key has to be stored anywhere."""
    os.makedirs(outdir, exist_ok=True)
    key = os.path.join(outdir, "key.pem")
    csr = os.path.join(outdir, "req.csr")
    subprocess.check_call(["openssl", "req", "-new", "-newkey", "rsa:2048", "-nodes", "-keyout", key,
                           "-out", csr, "-subj", "/CN=Chogan CI/O=Chogan"])
    s, d = call("POST", "/v1/certificates", {"data": {"type": "certificates", "attributes": {
        "certificateType": "IOS_DISTRIBUTION", "csrContent": open(csr).read()}}})
    show("create certificate", s, d)
    if s not in (200, 201):
        sys.exit(1)
    cert_id = d["data"]["id"]
    open(os.path.join(outdir, "dist.cer"), "wb").write(base64.b64decode(d["data"]["attributes"]["certificateContent"]))
    s, d = call("GET", "/v1/bundleIds?filter[identifier]=" + BUNDLE)
    show("find bundle id", s, d)
    bid = next((b["id"] for b in d.get("data", []) if b["attributes"]["identifier"] == BUNDLE), None)
    if not bid:
        call("DELETE", "/v1/certificates/" + cert_id)
        print("bundle id not registered")
        sys.exit(1)
    s, d = call("POST", "/v1/profiles", {"data": {"type": "profiles", "attributes": {
        "name": "Chogan CI " + str(int(time.time())), "profileType": "IOS_APP_STORE"}, "relationships": {
        "bundleId": {"data": {"type": "bundleIds", "id": bid}},
        "certificates": {"data": [{"type": "certificates", "id": cert_id}]}}}})
    show("create profile", s, d)
    if s not in (200, 201):
        call("DELETE", "/v1/certificates/" + cert_id)
        sys.exit(1)
    prof_id = d["data"]["id"]
    open(os.path.join(outdir, "app.mobileprovision"), "wb").write(base64.b64decode(d["data"]["attributes"]["profileContent"]))
    json.dump({"certificate": cert_id, "profile": prof_id, "name": d["data"]["attributes"]["name"]},
              open(os.path.join(outdir, "ids.json"), "w"))
    print("signing assets written")


def unsign(outdir):
    ids = json.load(open(os.path.join(outdir, "ids.json")))
    for kind, path in (("profile", "/v1/profiles/"), ("certificate", "/v1/certificates/")):
        s, d = call("DELETE", path + ids[kind])
        show("delete " + kind, s, d)


def testflight():
    """Why a TestFlight link refuses testers. Read only. The Actions log of this repository is
    public, so it prints states and which fields are filled, never the link or any contact."""
    def get(path):
        s, d = call("GET", path)
        if s != 200:
            show(path.split("?")[0], s, d)
            sys.exit(1)
        return d
    apps = get("/v1/apps?filter[bundleId]=" + BUNDLE)["data"]
    if not apps:
        print("no app record for", BUNDLE)
        sys.exit(1)
    app = apps[0]["id"]
    d = get("/v1/builds?limit=10&sort=-uploadedDate&filter[app]=%s&include=buildBetaDetail,betaAppReviewSubmission" % app)
    inc = {(i["type"], i["id"]): i["attributes"] for i in d.get("included", [])}
    def rel(b, name, kind):
        ref = (b["relationships"].get(name) or {}).get("data")
        return inc.get((kind, ref["id"]), {}) if ref else {}
    for b in d["data"]:
        det = rel(b, "buildBetaDetail", "buildBetaDetails")
        sub_ = rel(b, "betaAppReviewSubmission", "betaAppReviewSubmissions")
        print("build", b["attributes"]["version"], b["attributes"]["processingState"],
              "expired=%s" % b["attributes"].get("expired"),
              "internal=%s external=%s" % (det.get("internalBuildState"), det.get("externalBuildState")),
              "review=%s" % sub_.get("betaReviewState"))
    for g in get("/v1/betaGroups?filter[app]=" + app)["data"]:
        a = g["attributes"]
        builds = get("/v1/betaGroups/%s/builds?limit=20" % g["id"])["data"]
        print("group internal=%s publicLinkEnabled=%s limitEnabled=%s limit=%s builds=%s" % (
            a.get("isInternalGroup"), a.get("publicLinkEnabled"), a.get("publicLinkLimitEnabled"),
            a.get("publicLinkLimit"), [b["attributes"]["version"] for b in builds]))
    detail = get("/v1/apps/%s/betaAppReviewDetail" % app)["data"]["attributes"]
    print("review contact filled:", sorted(k for k, v in detail.items() if v not in (None, "")))
    for loc in get("/v1/apps/%s/betaAppLocalizations" % app)["data"]:
        a = loc["attributes"]
        print("test info", a.get("locale"), "filled:", sorted(k for k, v in a.items() if v not in (None, "")))


META = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fastlane", "metadata", "ios")


def need(label, status, data, ok=(200, 201)):
    if status not in ok:
        show(label, status, data)
        sys.exit(1)
    return data


def text(locale, name):
    with open(os.path.join(META, locale, name), encoding="utf-8") as f:
        return f.read().strip()


def put_screenshots(set_id, files):
    """Replaces a screenshot set with the given PNG files, in order (#1110)."""
    import hashlib
    s, d = call("GET", "/v1/appScreenshotSets/%s/appScreenshots" % set_id)
    for old in need("list screenshots", s, d).get("data", []):
        call("DELETE", "/v1/appScreenshots/" + old["id"])
    for path in files:
        raw = open(path, "rb").read()
        s, d = call("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots", "attributes": {
            "fileName": os.path.basename(path), "fileSize": len(raw)}, "relationships": {
            "appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}}}})
        shot = need("reserve " + os.path.basename(path), s, d)["data"]
        for op in shot["attributes"]["uploadOperations"]:
            req = urllib.request.Request(op["url"], method=op["method"], data=raw[op["offset"]:op["offset"] + op["length"]])
            for h in op["requestHeaders"]:
                req.add_header(h["name"], h["value"])
            urllib.request.urlopen(req, timeout=60).read()
        s, d = call("PATCH", "/v1/appScreenshots/" + shot["id"], {"data": {"type": "appScreenshots", "id": shot["id"],
            "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(raw).hexdigest()}}})
        need("commit " + os.path.basename(path), s, d)
    print("screenshots uploaded:", len(files))
    wait_delivery(set_id)


def wait_delivery(set_id, tries=40):
    """Apple checks an image after the upload returns, so an early look says only
    UPLOAD_COMPLETE; wait until each one is accepted or refused (#1476)."""
    for attempt in range(tries):
        s, d = call("GET", "/v1/appScreenshotSets/%s/appScreenshots" % set_id)
        found = [x["attributes"].get("assetDeliveryState") or {} for x in need("read screenshots", s, d).get("data", [])]
        states = [x.get("state") for x in found]
        if "FAILED" in states:
            print("screenshot refused, states:", states, "errors:", [x.get("errors") for x in found if x.get("state") == "FAILED"])
            sys.exit(1)
        if states and all(x == "COMPLETE" for x in states):
            print("screenshots accepted:", len(states))
            return
        time.sleep(15)
    print("screenshots still not accepted, states:", states)
    sys.exit(1)


def listing():
    """Fills the English (U.S.) App Store page from fastlane/metadata/ios: name, subtitle,
    privacy URL, description, keywords, URLs, screenshots and the age rating. The app
    privacy answers, price and review contact are not in the API and stay with the owner."""
    loc = "en-US"
    s, d = call("GET", "/v1/apps?filter[bundleId]=" + BUNDLE)
    apps = need("find app", s, d)["data"]
    if not apps:
        print("no app record for", BUNDLE)
        sys.exit(1)
    app = apps[0]["id"]
    s, d = call("GET", "/v1/apps/%s/appInfos" % app)
    infos = need("app infos", s, d)["data"]
    info = infos[0]["id"]
    s, d = call("GET", "/v1/appInfos/%s/appInfoLocalizations" % info)
    mine = [x for x in need("info localizations", s, d)["data"] if x["attributes"]["locale"] == loc]
    attrs = {"name": text(loc, "name.txt"), "subtitle": text(loc, "subtitle.txt"), "privacyPolicyUrl": text(loc, "privacy_url.txt")}
    if mine:
        s, d = call("PATCH", "/v1/appInfoLocalizations/" + mine[0]["id"], {"data": {"type": "appInfoLocalizations", "id": mine[0]["id"], "attributes": attrs}})
    else:
        s, d = call("POST", "/v1/appInfoLocalizations", {"data": {"type": "appInfoLocalizations", "attributes": dict(attrs, locale=loc),
            "relationships": {"appInfo": {"data": {"type": "appInfos", "id": info}}}}})
    need("app info text", s, d)
    s, d = call("GET", "/v1/apps/%s/appStoreVersions?filter[platform]=IOS&limit=5" % app)
    versions = need("versions", s, d)["data"]
    for v in versions:
        print("version", v["attributes"]["versionString"], v["attributes"]["appStoreState"])
    ver = [v for v in versions if v["attributes"]["appStoreState"] in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED")]
    if not ver:
        print("no editable version")
        sys.exit(1)
    ver = ver[0]["id"]
    s, d = call("GET", "/v1/appStoreVersions/%s/appStoreVersionLocalizations" % ver)
    mine = [x for x in need("version localizations", s, d)["data"] if x["attributes"]["locale"] == loc]
    attrs = {"description": text(loc, "description.txt"), "keywords": text(loc, "keywords.txt"),
             "promotionalText": text(loc, "promotional_text.txt"), "marketingUrl": text(loc, "marketing_url.txt"),
             "supportUrl": text(loc, "support_url.txt")}
    if mine:
        vloc = mine[0]["id"]
        s, d = call("PATCH", "/v1/appStoreVersionLocalizations/" + vloc, {"data": {"type": "appStoreVersionLocalizations", "id": vloc, "attributes": attrs}})
    else:
        s, d = call("POST", "/v1/appStoreVersionLocalizations", {"data": {"type": "appStoreVersionLocalizations", "attributes": dict(attrs, locale=loc),
            "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver}}}}})
        vloc = need("version text", s, d)["data"]["id"]
    need("version text", s, d)
    s, d = call("GET", "/v1/appStoreVersionLocalizations/%s/appScreenshotSets" % vloc)
    sets = {x["attributes"]["screenshotDisplayType"]: x["id"] for x in need("screenshot sets", s, d)["data"]}
    # the app runs on iPad too, so Apple wants both sizes; both are read before either
    # set is replaced, so a missing folder cannot leave the page half updated
    wanted = []
    for kind, sub in (("APP_IPHONE_67", ""), ("APP_IPAD_PRO_3GEN_129", "ipad")):
        folder = os.path.join(META, loc, "screenshots", sub)
        shots = sorted(os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".png")) if os.path.isdir(folder) else []
        if not shots:
            print("no screenshots to upload for", kind)
            sys.exit(2)
        wanted.append((kind, shots))
    for kind, shots in wanted:
        if kind not in sets:
            s, d = call("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": kind},
                "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": vloc}}}}})
            sets[kind] = need("screenshot set", s, d)["data"]["id"]
        put_screenshots(sets[kind], shots)
    s, d = call("GET", "/v1/appInfos/%s/ageRatingDeclaration" % info)
    rating = need("age rating", s, d)["data"]
    none = {k: "NONE" for k in ("alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated", "horrorOrFearThemes",
            "matureOrSuggestiveThemes", "medicalOrTreatmentInformation", "profanityOrCrudeHumor", "sexualContentGraphicAndNudity",
            "sexualContentOrNudity", "violenceCartoonOrFantasy", "violenceRealistic", "violenceRealisticProlongedGraphicOrSadistic",
            "gunsOrOtherWeapons")}
    flags = {k: False for k in ("gambling", "unrestrictedWebAccess", "lootBox", "messagingAndChat", "userGeneratedContent",
             "advertising", "parentalControls", "healthOrWellnessTopics", "ageAssurance", "socialMedia")}
    have = rating["attributes"]
    print("age rating fields:", {k: v for k, v in sorted(have.items())})
    body = {k: v for k, v in {**none, **flags}.items() if k in have}
    s, d = call("PATCH", "/v1/ageRatingDeclarations/" + rating["id"], {"data": {"type": "ageRatingDeclarations", "id": rating["id"], "attributes": body}})
    show("age rating", s, d)
    print("listing done")


def internal_testers():
    """Adds every App Store Connect user of the team to the app's internal TestFlight group
    (#1451). Internal builds need no beta review, so a fix can be tried within minutes; the
    public-link group waits a day for each build. Prints counts only: this log is public."""
    s, d = call("GET", "/v1/apps?filter[bundleId]=" + BUNDLE)
    app = need("find app", s, d)["data"][0]["id"]
    s, d = call("GET", "/v1/betaGroups?filter[app]=%s&filter[isInternalGroup]=true" % app)
    groups = need("groups", s, d)["data"]
    if not groups:
        print("no internal group")
        sys.exit(1)
    group = groups[0]["id"]
    s, d = call("GET", "/v1/users?limit=50")
    users = need("users", s, d)["data"]
    print("team users:", len(users))
    for u in users:
        a = u["attributes"]
        s, d = call("POST", "/v1/betaTesters", {"data": {"type": "betaTesters", "attributes": {
            "email": a["username"], "firstName": a.get("firstName") or "Owner", "lastName": a.get("lastName") or "Owner"},
            "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": group}]}}}})
        show("add internal tester", s, d)
    s, d = call("GET", "/v1/betaGroups/%s/betaTesters?limit=50" % group)
    print("internal group testers:", len(need("testers", s, d)["data"]))


def prepare():
    """Sets the App Store version to APP_VERSION, attaches the processed build numbered
    APP_VERSION_CODE and makes the app free when it has no price (#1471). It never submits
    for review. The Actions log is public, so it prints which fields are filled, no values
    of any contact."""
    with open(os.path.join(META, "..", "..", "..", "www", "version.js"), encoding="utf-8") as f:
        src = f.read()
    want = re.search(r"APP_VERSION = '([^']+)'", src).group(1)
    code = re.search(r"APP_VERSION_CODE = (\d+)", src).group(1)

    def get(label, path):
        s, d = call("GET", path)
        return need(label, s, d)["data"]

    apps = get("find app", "/v1/apps?filter[bundleId]=" + BUNDLE)
    if not apps:
        print("no app record for", BUNDLE)
        sys.exit(1)
    app = apps[0]["id"]
    # looked up before any write, so a missing build leaves the page as it was
    builds = get("builds", "/v1/builds?filter[app]=%s&filter[version]=%s" % (app, code))
    build = next((b for b in builds if b["attributes"]["version"] == code and b["attributes"]["processingState"] == "VALID"), None)
    if not build:
        print("no processed build", code, "for", want)
        sys.exit(1)
    editable = ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY")
    ver = next((v for v in get("versions", "/v1/apps/%s/appStoreVersions?filter[platform]=IOS&limit=5" % app)
                if v["attributes"]["appStoreState"] in editable), None)
    if not ver:
        print("no editable version")
        sys.exit(1)
    s, d = call("PATCH", "/v1/appStoreVersions/" + ver["id"], {"data": {"type": "appStoreVersions", "id": ver["id"],
        "attributes": {"versionString": want}}})
    need("version number", s, d)
    s, d = call("PATCH", "/v1/appStoreVersions/%s/relationships/build" % ver["id"], {"data": {"type": "builds", "id": build["id"]}})
    need("attach build", s, d, ok=(200, 204))
    print("version", want, "has build", code)

    # a schedule can exist with no price in it, which is still an app with no price
    s, d = call("GET", "/v1/apps/%s/appPriceSchedule" % app)
    priced = False
    if s != 404:
        need("price schedule", s, d)
        # Apple answers 404 here, not an empty list, while the app has no price
        s, d = call("GET", "/v1/appPriceSchedules/%s/manualPrices?limit=1" % d["data"]["id"])
        if s != 404:
            priced = bool(need("prices", s, d)["data"])
    if not priced:
        points = get("price points", "/v1/apps/%s/appPricePoints?filter[territory]=USA&limit=200" % app)
        free = next((x["id"] for x in points if float(x["attributes"]["customerPrice"]) == 0), None)
        if not free:
            print("no free price point")
            sys.exit(1)
        s, d = call("POST", "/v1/appPriceSchedules", {"data": {"type": "appPriceSchedules", "relationships": {
            "app": {"data": {"type": "apps", "id": app}},
            "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
            "manualPrices": {"data": [{"type": "appPrices", "id": "${free}"}]}}},
            "included": [{"type": "appPrices", "id": "${free}", "attributes": {"startDate": None},
                          "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free}}}}]})
        need("free price", s, d)
        print("price: set to free")
    else:
        print("price: already set, left as it is")

    def empty(label, path, fields):
        s, d = call("GET", path) if path else (200, {"data": {"attributes": fields[1]}})
        have = ((d.get("data") or {}).get("attributes") or {}) if s == 200 else {}
        names = fields[0] if path else fields
        print(label, "empty:", [k for k in names if have.get(k) in (None, "")])

    print("build export compliance answered:", build["attributes"].get("usesNonExemptEncryption") is not None)
    if not ver["attributes"].get("copyright"):
        # the same holder and year as LICENSE, so the two cannot drift apart
        with open(os.path.join(META, "..", "..", "..", "LICENSE"), encoding="utf-8") as f:
            line = re.search(r"^Copyright \(c\) (.+)$", f.read(), re.M).group(1).strip()
        s, d = call("PATCH", "/v1/appStoreVersions/" + ver["id"], {"data": {"type": "appStoreVersions", "id": ver["id"],
            "attributes": {"copyright": line}}})
        need("copyright", s, d)
        print("copyright: set from LICENSE")
    empty("review contact", "/v1/appStoreVersions/%s/appStoreReviewDetail" % ver["id"],
          (("contactFirstName", "contactLastName", "contactPhone", "contactEmail"), None))
    locs = get("version text", "/v1/appStoreVersions/%s/appStoreVersionLocalizations" % ver["id"])
    for loc in locs:
        a = loc["attributes"]
        sets = get("screenshot sets", "/v1/appStoreVersionLocalizations/%s/appScreenshotSets" % loc["id"])
        print("page", a.get("locale"), "empty:", [k for k in ("description", "keywords", "supportUrl") if not a.get(k)],
              "screenshot sets:", len(sets))
    print("app privacy answers: not in the API, check them in App Store Connect")
    s, d = call("GET", "/v1/apps/" + app)
    print("content rights answered:", bool((d.get("data") or {}).get("attributes", {}).get("contentRightsDeclaration")))
    infos = get("app infos", "/v1/apps/%s/appInfos" % app)
    # a live app has two records; the one being edited is not the one on sale
    info = next((i for i in infos if (i["attributes"].get("state") or i["attributes"].get("appStoreState")) in editable), infos[0])
    s, d = call("GET", "/v1/appInfos/%s/primaryCategory" % info["id"])
    category = (d.get("data") or {}).get("id") if s == 200 else None
    if not category:
        s, d = call("PATCH", "/v1/appInfos/" + info["id"], {"data": {"type": "appInfos", "id": info["id"], "relationships": {
            "primaryCategory": {"data": {"type": "appCategories", "id": "GAMES"}}}}})
        need("category", s, d)
        category = "GAMES"
    print("primary category:", category)


def review_notes():
    """Writes fastlane/metadata/ios/review_notes.txt into the Notes field of App Review
    Information. Apple asked for these answers there as well as in the reply (guideline 2.1,
    2026-12-13), and the reply itself can only be sent from the web page."""
    with open(os.path.join(META, "review_notes.txt"), encoding="utf-8") as f:
        notes = f.read().strip()
    if not notes or len(notes.encode("utf-8")) > 4000:
        print("review notes must be 1 to 4000 bytes")
        sys.exit(1)

    def get(label, path):
        s, d = call("GET", path)
        return need(label, s, d)["data"]

    apps = get("find app", "/v1/apps?filter[bundleId]=" + BUNDLE)
    if not apps:
        print("no app record for", BUNDLE)
        sys.exit(1)
    ver = get("versions", "/v1/apps/%s/appStoreVersions?filter[platform]=IOS&limit=1" % apps[0]["id"])[0]
    path = "/v1/appStoreVersions/%s/appStoreReviewDetail" % ver["id"]
    detail = get("review detail", path)
    s, d = call("PATCH", "/v1/appStoreReviewDetails/" + detail["id"], {"data": {"type": "appStoreReviewDetails",
        "id": detail["id"], "attributes": {"notes": notes}}})
    need("write notes", s, d)
    if get("read back", path)["attributes"].get("notes") != notes:
        print("review notes did not read back")
        sys.exit(1)
    print("review notes written:", len(notes.encode("utf-8")), "bytes, version state", ver["attributes"].get("appStoreState"))


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "sign":
        return sign(sys.argv[2])
    if len(sys.argv) > 2 and sys.argv[1] == "unsign":
        return unsign(sys.argv[2])
    mode = sys.argv[1] if len(sys.argv) > 1 else "check"
    if mode == "testflight":
        return testflight()
    if mode == "internal-testers":
        return internal_testers()
    if mode == "listing":
        return listing()
    if mode == "prepare":
        return prepare()
    if mode == "review-notes":
        return review_notes()
    s, d = call("GET", "/v1/apps?limit=200")
    show("apps", s, d)
    if s != 200:
        sys.exit(1)
    print("apps:", [a["attributes"]["bundleId"] for a in d["data"]])
    s, ids = bundles()
    if s != 200:
        sys.exit(1)
    print("bundle ids:", ids)
    if mode == "register-bundle" and BUNDLE not in ids:
        s, d = call("POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {
            "identifier": BUNDLE, "name": "Chogan", "platform": "IOS"}}})
        show("register " + BUNDLE, s, d)
        if s not in (200, 201):
            sys.exit(1)
        s, ids = bundles()
        if BUNDLE not in ids:
            print("registered bundle id not read back")
            sys.exit(1)
    print("bundle id present:", BUNDLE in ids)
    s, d = call("GET", "/v1/builds?limit=20&sort=-uploadedDate")
    show("builds", s, d)
    if s == 200:
        print("builds:", [(b["attributes"]["version"], b["attributes"]["processingState"]) for b in d["data"]])


main()
