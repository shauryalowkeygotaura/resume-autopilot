# resume-autopilot

Type a role, get a tailored one-page PDF resume. Every line comes from `data/verified-claims.json`, so the tailoring never invents experience.

**Live demo:** https://shauryalowkeygotaura.github.io/resume-autopilot/

## Quick start

```bash
git clone https://github.com/shauryalowkeygotaura/resume-autopilot && cd resume-autopilot && npm install && npm run dev
```

Then open http://localhost:3000.

## How it works

- `data/master-profile.json`: everything you have done
- `data/verified-claims.json`: the claims allowed on a resume
- `npm run verify-claims`: checks every claim in the profile is backed
- `npm test`: vitest suite

## License

MIT
