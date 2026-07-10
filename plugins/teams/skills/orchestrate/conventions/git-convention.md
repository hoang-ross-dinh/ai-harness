# Git Convention — MR Description Templates

Select the correct template based on `<TARGET_ENV>` provided by the orchestrator. Fill in section 1 (what/why) from your implementation context. **Tick each checkbox only after verifying the condition is true** (e.g., confirm no conflicts before ticking "No conflict").

---

## Template: Dev (dev) — Merge to `master`

```
# 1. What this MR does? / Why we need it?

-
-

# 2. Make sure that you've checked the boxes below before you submit MR
- [ ] I have read [Coding guideline](https://<your-gitlab>/<group>/<repo>/-/tree/master/docs/convention).
- [ ] I have read [Git naming convention](https://<your-wiki>/Git+naming+convention), so I tick one of those three below:
  - [ ] My branch has name match the convention `<ticket-id>-explanation`.
- [ ] No conflict with `master` branch.

# 3. [Optional] Which issue this PR fixes


# 4. [Optional] CHANGELOG/Release Notes


Thanks for your MR, you're awesome! :+1:
```

---

## Template: Staging (staging/hotfix) — Merge to `production`

```
# 1. What this MR does? / Why we need it?

-
  -

# 2. Make sure that you've checked the boxes below before you submit MR
- [ ] This is a MR to `production` branch.
- [ ] I have read [Coding guideline](https://<your-gitlab>/<group>/<repo>/-/tree/master/docs/convention).
- [ ] I have read [Git naming convention](https://<your-wiki>/Git+naming+convention), so I tick one of those three below:
  - [ ] This is a hotfix and my branch has name match the convention `hotfix-<ticket-id>-explanation`.
  - [ ] This is the MR from `master` to `production`.
- [ ] No conflict with `production` branch.

# 3. [Optional] Which issue this PR fixes


# 4. [Optional] CHANGELOG/Release Notes


Thanks for your MR, you're awesome! :+1:
```

---

## Template: Squad Environment

```
# 1. What this MR does? / Why we need it?

-
-

# 2. [Optional] CHANGELOG/Release Notes


Thanks for your MR, you're awesome! :+1:
```
