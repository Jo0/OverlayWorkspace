#!/usr/bin/env python3
"""Copy the guide pages (docs/guide/*.md) into a clone of the GitHub wiki.

The guide lives in the repo, where the app's Help reads it; the wiki is a
copy. Clone the wiki once, then run this after changing a page:

    git clone https://github.com/Jo0/OverlayWorkspace.wiki.git ../OverlayWorkspace.wiki
    python tools/sync-wiki.py ../OverlayWorkspace.wiki
    cd ../OverlayWorkspace.wiki && git add -A && git commit -m "Sync guide" && git push

Pages removed from docs/guide are removed from the wiki too. Nothing is
committed or pushed by this script.
"""
import argparse, pathlib, shutil, sys

GUIDE = pathlib.Path(__file__).resolve().parent.parent / "docs" / "guide"

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("wiki", type=pathlib.Path, help="path to a clone of the wiki repository")
    wiki = ap.parse_args().wiki.resolve()
    if not (wiki / ".git").exists():
        sys.exit(f"{wiki} is not a git clone (clone the .wiki.git repository first)")
    pages = {p.name for p in GUIDE.glob("*.md")}
    for p in sorted(pages):
        shutil.copyfile(GUIDE / p, wiki / p)
        print("copied", p)
    for old in wiki.glob("*.md"):
        if old.name not in pages:
            old.unlink()
            print("removed", old.name)

if __name__ == "__main__":
    main()
