# bash setup.sh: gets jods 4.5.0 to compare with, from its tag. Run it once, inside a clone of jods.
cd "$(dirname "$0")" && root=$(git rev-parse --show-toplevel)
git -C "$root" rev-parse -q --verify v4.5.0 >/dev/null || git -C "$root" fetch -q origin tag v4.5.0
rm -rf v/jods45/src && mkdir -p v/jods45 && git -C "$root" archive v4.5.0 src | tar -x -C v/jods45 && rm -rf v/jods45/src/__tests__ && echo "jods 4.5.0 is in v/jods45/src"
