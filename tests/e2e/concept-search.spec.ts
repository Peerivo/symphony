import {test,expect} from "@playwright/test";
test("concept search resolves a practical question and exposes its source hypothesis",async({page})=>{
 await page.goto("/search?q="+encodeURIComponent("Мне хочется отплатить своему обидчику"));
 await expect(page.getByRole("link",{name:"Rom.12.19",exact:true})).toBeVisible();
 await page.getByRole("link",{name:"Собрать материалы для исследования →"}).click();
 await page.getByRole("button",{name:"Собрать источники"}).click();
 await expect(page.getByText(/Смысловые понятия: Отказ от мести/)).toBeVisible();
 await expect(page.getByRole("heading",{name:"Синодальный перевод (индекс 66 книг) · Rom.12.19"})).toBeVisible();
 await expect(page.getByRole("link",{name:"Rom.12.19 · Азбука веры"})).toHaveAttribute("href","https://azbyka.ru/biblia/in/?Rom.12:19=");
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});
