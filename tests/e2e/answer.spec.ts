import {test,expect} from "@playwright/test";
test("topic research UI distinguishes original, missing and link-only sources; AI requires consent and is off",async({page,request})=>{
 await page.goto("/research?topic=compare:christ");
 await expect(page.getByRole("heading",{name:"Иса и Иисус Христос"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Подготовить черновик ИИ"})).toBeDisabled();
 await page.getByRole("button",{name:"Собрать источники"}).click();
 await expect(page.getByRole("heading",{name:"Проверяемые материалы"})).toBeVisible();
 await expect(page.getByText("Tanzil Project · 4:171",{exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Полнота источников по теме"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Азбука веры · толкования по стихам"})).toBeVisible();
 await expect(page.getByRole("combobox",{name:"Глубина исследования"})).toHaveValue("compact");
 await expect(page.getByText("Лимит входного пакета ИИ:",{exact:false})).toBeVisible();
 await expect(page.getByText("Только ссылка",{exact:false}).first()).toBeVisible();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`horizontal overflow at ${width}px`).toBe(true);
 }
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"Подготовить черновик ИИ"}).click();
 await expect(page.getByRole("status")).toHaveText("ИИ пока не подключён");
 const bad=await request.post("/api/answer",{headers:{origin:"http://127.0.0.1:34391"},data:{query:"Ин 3:16"}});
 expect(bad.status()).toBe(400);expect((await bad.json()).error).toBe("consent_required");
 const denied=await request.post("/api/answer",{headers:{origin:"https://example.invalid"},data:{query:"Ин 3:16",consent:true}});
 expect(denied.status()).toBe(403);
});
