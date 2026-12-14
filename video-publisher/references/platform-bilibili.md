# Bilibili Adapter Contract

Before changing the Bilibili adapter, read `platform-common.md` and `ego-browser-workflow.md`.

## Contents

- Draft resolution and upload entry recovery
- Metadata, declarations, and exact tags
- Custom cover and required gates

## Draft Resolution

Bilibili is the only platform with a tested automatic quarantine path.

Treat `本地浏览器存在…未提交的视频 / 继续编辑` as unresolved identity:

1. Click `继续编辑`.
2. If the resumed filename or expected title matches the package, reuse the target.
3. If another video owns the editor, click `存草稿`.
4. Return to the upload URL and verify that the page is clean before uploading the target.

The detector must distinguish:

```text
anyUploaded: a completed video exists
targetUploaded: the requested filename/title owns that completed video
```

Do not equate “target not found” with “no active upload”. This false equivalence previously skipped foreign-draft quarantine.

## Upload Entry Recovery

The current task-space tab may remain on another authenticated `member.bilibili.com` page that has no upload input. Treat this as a bounded page-readiness state, not immediate selector drift:

1. Wait for the target, an active upload, a restore banner, or the real upload input.
2. After six failed probes, navigate to the exact maintained upload URL once, only when no uploaded draft owns the page.
3. Re-arm the final-publish guard because full navigation replaces the guarded document.
4. Activate and focus the new page lifecycle before accepting its input.
5. Scope the file input to `.bcc-upload-wrapper`; ignore detached 1×1 video inputs elsewhere in the document.
6. Require upload progress or completed target evidence within 20 seconds after injection.

This flow was reproduced from the authenticated creator home page with zero video inputs. A hidden navigated page accepted a 93 MB file into `input.files` but did not start the upload component. The same clean page started immediately after lifecycle activation and reached `上传完成`. A later full recovery run recorded one navigation, reused the matching restored target without reinjection, and preserved the armed final-publish guard.

## Metadata And Declarations

视频上传仍在进行时，只要 fresh inspection 同时证明标题和标签输入控件可见，就可通过单宽 UI 队列提前修复标题与标签。简介、创作声明、原创权益和封面仍必须等上传完成。平台后续自动标签若改变集合，正式 mutation 会再次执行精确修复。

Set and independently verify:

```text
exact title
exact description
内容无需标注
内容为自制：未经作者允许，禁止转载
```

Bilibili may show the self-made value in the input while keeping `内容无需标注` in selected component state. Require both observations.

Preserve the current relevant partition unless a confirmed package requires another one. The current production ready model does not claim that it automatically chooses a partition.

## Tags

Read chips directly from `.label-item-v2-container`, not a broad body-text segment.

Remove unexpected tags through the chip component’s real close behavior. Keep only requested tags plus any exact automatic tags supplied by `bilibiliAllowedAutoTags`. The default allowlist is empty; do not embed content-category defaults in the adapter.

```text
"bilibiliAllowedAutoTags": []
```

Remove unexpected chips one at a time and wait for Vue state to settle after each close. Closing several chips synchronously from one stale DOM snapshot causes only the last batched removal to persist; this was reproduced with the automatic `学习`, `课程`, and `经验分享` chips.

Add missing tags one at a time using real focus, CDP text insertion, and real Enter. Wait for platform validation and a visible chip before continuing.

Critical rule: if the tag input is already empty, do not press Backspace; Bilibili interprets it as deleting the last committed chip.

The final tag set must contain every requested chip, no duplicate/malformed chip, and no unapproved extra chip.

If Bilibili reports that a requested tag is topic-only and cannot be added as a custom tag, preserve a typed metadata blocker. Some broad words are refused silently instead: the input clears after Enter and no chip appears (seen with `程序员` on 2026-12-14). That is a platform rule, not an adapter fault; choose another word in the package. Continue independent cover repair so one rejected tag does not leave the rest of the draft unfinished. Do not silently drop or replace the requested tag.

## Custom Cover

When custom covers are enabled, upload `cover.horizontal4x3Path` to `首页推荐封面（4:3）` and `cover.horizontal16x9Path` to `个人空间封面（16:9）` separately. Disable `双比例同步改动` before uploading; synchronized crops are not evidence that the second source file was uploaded. Require the selected filename and size and the accepted CDN image for each slot.

Upload through the active `.bcc-upload-wrapper` image input. The cover editor’s final control can be a `div.button.submit`, not a native button. Wait until its exact label becomes `完成`, click it through the real input channel, and require the editor to close.

On the currently tested editor, a correctly targeted real selector click may still be swallowed by the framework or time out at the CDP input boundary. First attempt the real click. If it times out, or the same visible `封面制作` dialog and the same enabled `.button.submit` control remain after the settle window, the adapter may invoke that exact scoped control through the page framework once. Record `frameworkFallbackUsed`, then still require the dialog to close and the accepted main-page cover URL to appear. Never broaden this fallback to text search or to any final-publish control.

The editor renders each slot in one of two states. A slot that holds an image is a canvas, `#editor_4_3` or `#editor_16_9`. A slot with no image is an empty uploader, `.cover-editor-panel-canvas-empty.ratio_4_3` or `.ratio_16_9`, with its own file input and no canvas element. On a freshly uploaded draft whose main card still reads `添加封面`, the editor opens with empty uploaders and replaces them with canvases a moment later, once a frame cover has loaded; clicking `#editor_4_3` in that window fails with `Element not found` (live observation 2026-12-14: empty on the first poll, canvas 0.5 s later). Poll the slot state per slot and prefer the canvas. Only when the empty uploader persists for the whole bounded window, inject the file into that slot's own scoped input, never click the uploader (it opens the native file chooser), wait for the canvas to materialize, then select it. From there both states share the same proof.

Select `#editor_4_3` and `#editor_16_9` and read their parent `active` state before each upload. The shared upload area must expose a new loaded image URL with the selected file’s ratio. In the tested editor, `.cover-content` binds `cover-list`; match its unique entry to the visible primary `.cover-module-main .cover-img` URL, excluding PK covers. That entry’s `extra` is 4:3 and `main` is 16:9. Require each accepted CDN image to have the expected dimensions, `source: upload`, and an origin matching that slot’s uploaded preview. Identical files may retain a content-addressed CDN URL; fresh source selection, closed editor, and both live bound outputs are still required. Recheck the first slot after uploading the second.

A matching checkpoint is only expected identity evidence. If a restored same-target editor does not expose the checkpoint URL on the live main cover, do not mark the cover ready. Re-upload the exact asset, record the new action receipt, and independently verify the main card even when the content-addressed CDN URL is unchanged.

## Required Gates

```text
authenticated
correct target or clean quarantined state
video fully uploaded
exact title and description
exact requested tag chips plus only allowed auto-tags
both declaration states
independent 4:3 homepage and 16:9 personal-space source receipts when enabled
no blocking dialog
visible enabled 立即投稿 button
final publish not clicked
```

实测记录和待回归边界见 `acceptance-history.md`。
