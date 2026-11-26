import { App, Modal, Setting } from "obsidian";

/**
 * 重命名标题的输入弹窗（配合「借助插件重命名」使用）。
 *
 * 与直接在文档里改字不同：走这个弹窗改名后，插件会**立刻**把收藏的标题与 coreTitle
 * 一起更新（见 main.ts renameBookmarkHeading），因此收藏不会失效、虚线也不会消失。
 */
export class HeadingRenameModal extends Modal {
    private value: string;
    private submitted = false;
    private resolveFn: (v: string | null) => void;

    constructor(
        app: App,
        private initial: string,
        resolveFn: (v: string | null) => void
    ) {
        super(app);
        this.value = initial;
        this.resolveFn = resolveFn;
    }

    onOpen(): void {
        const { contentEl } = this;
        this.modalEl.addClass("hd-modal-root");
        contentEl.createEl("h3", { text: "重命名标题" });
        contentEl.createEl("p", {
            text: "改名后收藏会同步更新，不会失效（文档里的虚线保持在原位）。",
            cls: "mod-warning",
        });

        let input: HTMLInputElement | null = null;
        new Setting(contentEl).setName("新标题").addText((t) => {
            input = t.inputEl;
            t.setValue(this.initial).onChange((v) => (this.value = v));
            t.inputEl.addEventListener("keydown", (e: KeyboardEvent) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    this.submitted = true;
                    this.close();
                }
            });
        });

        new Setting(contentEl)
            .addButton((b) =>
                b
                    .setButtonText("重命名")
                    .setCta()
                    .onClick(() => {
                        this.submitted = true;
                        this.close();
                    })
            )
            .addButton((b) =>
                b.setButtonText("取消").onClick(() => {
                    this.submitted = false;
                    this.close();
                })
            );

        setTimeout(() => {
            input?.focus();
            input?.select();
        }, 0);
    }

    onClose(): void {
        this.contentEl.empty();
        this.resolveFn(this.submitted ? this.value.trim() : null);
    }

    /** 打开弹窗并等待结果：返回新标题；取消/关闭返回 null */
    static prompt(app: App, initial: string): Promise<string | null> {
        return new Promise((resolve) => {
            new HeadingRenameModal(app, initial, resolve).open();
        });
    }
}
