"""Runs `apple-asc.py prepare` against a fake App Store Connect; prints one JSON line (#1110)."""
import contextlib, io, json, os, re, sys, types

sys.modules["jwt"] = types.ModuleType("jwt")
SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "apple-asc.py")
CONTACT = "person@example.invalid"
VERSION_JS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "www", "version.js"), encoding="utf-8").read()
CODE = int(re.search(r"APP_VERSION_CODE = (\d+)", VERSION_JS).group(1))


def run(has_build=True, has_price=False, hollow=False):
    seen = {"version": None, "build": None, "price": None, "writes": 0, "submitted": False, "copyright": None, "category": None}

    def call(method, path, body=None):
        if method != "GET":
            seen["writes"] += 1
            if "Submission" in path:
                seen["submitted"] = True
            if method == "PATCH" and path == "/v1/appStoreVersions/v1":
                a = body["data"]["attributes"]
                seen["version"] = a.get("versionString", seen["version"])
                seen["copyright"] = a.get("copyright", seen["copyright"])
            if path == "/v1/appInfos/i1":
                seen["category"] = body["data"]["relationships"]["primaryCategory"]["data"]["id"]
            if path == "/v1/appStoreVersions/v1/relationships/build":
                seen["build"] = body["data"]["id"]
            if path == "/v1/appPriceSchedules":
                seen["price"] = body["included"][0]["relationships"]["appPricePoint"]["data"]["id"]
            return (204 if "relationships" in path else 201 if method == "POST" else 200), {"data": {}}
        if path.startswith("/v1/apps?"):
            return 200, {"data": [{"id": "a1", "attributes": {}}]}
        if path.startswith("/v1/builds?"):
            good = {"id": "build-now", "attributes": {"version": str(CODE), "processingState": "VALID", "usesNonExemptEncryption": False}}
            return 200, {"data": [good] if has_build else []}
        if "/appStoreVersions?" in path:
            return 200, {"data": [{"id": "v1", "attributes": {"versionString": "1.0", "appStoreState": "PREPARE_FOR_SUBMISSION", "copyright": "by hand" if has_price else None}}]}
        if path.endswith("/appPriceSchedule"):
            return (200, {"data": {"id": "s1"}}) if has_price or hollow else (404, {"errors": []})
        if "/manualPrices" in path:
            # the real API answers 404, not an empty list, for a schedule with no price
            return (200, {"data": [{"id": "m1"}]}) if has_price else (404, {"errors": []})
        if "/appPricePoints?" in path:
            return 200, {"data": [{"id": "paid", "attributes": {"customerPrice": "0.99"}}, {"id": "free-point", "attributes": {"customerPrice": "0.0"}}]}
        if path.endswith("/appStoreReviewDetail"):
            return 200, {"data": {"id": "r1", "attributes": {"contactEmail": CONTACT, "contactPhone": None}}}
        if path.endswith("/appStoreVersionLocalizations"):
            return 200, {"data": [{"id": "l1", "attributes": {"locale": "en-US", "description": "d", "keywords": "", "supportUrl": "u"}}]}
        if path.endswith("/appScreenshotSets"):
            return 200, {"data": [{"id": "ss1"}]}
        if path.endswith("/primaryCategory"):
            return (200, {"data": {"id": "BOOKS"}}) if has_price else (404, {"errors": []})
        if path.endswith("/appInfos"):
            return 200, {"data": [{"id": "live", "attributes": {"state": "READY_FOR_DISTRIBUTION"}},
                                  {"id": "i1", "attributes": {"state": "PREPARE_FOR_SUBMISSION"}}]}
        return 200, {"data": {"id": "x", "attributes": {}}}

    src = open(SCRIPT, encoding="utf-8").read()
    assert src.rstrip().endswith("main()")
    ns = {"__file__": SCRIPT, "__name__": "asc"}
    exec(compile(src.rstrip()[:-len("main()")], SCRIPT, "exec"), ns)
    ns["call"] = call
    sys.argv = ["apple-asc.py", "prepare"]
    out = io.StringIO()
    code = 0
    with contextlib.redirect_stdout(out):
        try:
            ns["main"]()
        except SystemExit as e:
            code = e.code
        except Exception as e:  # the old script has no such mode
            code = repr(e)
    lines = out.getvalue().splitlines()
    seen.update(exit=code, leaked=CONTACT in out.getvalue(), empty=[x for x in lines if " empty:" in x])
    return seen


print(json.dumps({"normal": run(), "priced": run(has_price=True), "missing": run(has_build=False), "hollow": run(hollow=True)}))
