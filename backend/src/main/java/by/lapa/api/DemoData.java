package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
class DemoData implements ApplicationRunner {
    @Value("${app.gallery:false}")
    private boolean gallery;
    private final PetRepository pets;
    private final PetService catalog;
    private final LedgerService ledger;

    DemoData(PetRepository pets, PetService catalog, LedgerService ledger) {
        this.pets = pets;
        this.catalog = catalog;
        this.ledger = ledger;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (pets.count() != 0) return;
        add(5, "Марс", Species.CAT, 18, Gender.MALE, "Друг", "Минск",
                "Корм на месяц", "Спокойный рыжий кот. Любит сидеть у окна и тихо мурлычет на руках.", 30, 15, 5);
        if (!gallery) return;
        add(4, "Снежок", Species.DOG, 36, Gender.MALE, "Лапки", "Минск",
                "Плановая вакцинация", "Знает команду «рядом» и очень любит лесные тропинки.", 80, 80, 65);
        add(3, "Финик", Species.OTHER, 9, Gender.MALE, "Ушастики", "Гродно",
                "Сено и корм для кролика", "Ручной кролик, очень любит свежую зелень и тихий голос.", 40, 35, 0);
        add(2, "Бим", Species.DOG, 10, Gender.MALE, "Доброе сердце", "Брест",
                "Восстановление после операции", "Уже начал опираться на лапу. Ему нужны занятия с реабилитологом.", 250, 105, 45);
        add(1, "Луна", Species.CAT, 36, Gender.FEMALE, "Кошкин дом", "Минск",
                "Лечение зубов", "Ласковая кошка с зелёными глазами. Нужна помощь с оплатой лечения в клинике.", 150, 140, 0);
        add(0, "Тедди", Species.DOG, 24, Gender.MALE, "Друг", "Минск",
                "Обследование у ветеринара", "Тедди обожает ловить мяч. Перед переездом в семью ему нужно пройти обследование.", 120, 96, 0);
    }

    private void add(int photo, String name, Species species, int age, Gender gender,
                     String shelter, String city, String goal, String story, int target, int raised, int spent) {
        PetView pet = catalog.create(new CreatePet(name, species, age, goal + ". " + story, shelter,
                BigDecimal.valueOf(target), city, species == Species.OTHER ? "Кролик" : null, gender, null), null);
        if (gallery) {
            pets.findById(pet.id()).orElseThrow().photoUrl = "/images/pets.webp#" + photo;
        }
        ledger.donate(new CreateDonation(pet.id(), BigDecimal.valueOf(raised), null, true,
                "Тестовый взнос"), "demo-donation-" + photo, null);
        if (spent > 0) {
            Category category = photo == 5 ? Category.FOOD : Category.MEDICINE;
            String label = photo == 5 ? "Корм для Марса" : photo == 4 ? "Вакцина и осмотр" : "Занятие по реабилитации";
            ledger.spend(new CreateExpense(pet.id(), BigDecimal.valueOf(spent), label,
                    category, "Демонстрационный расход", null, null), "demo-expense-" + photo);
        }
    }
}
