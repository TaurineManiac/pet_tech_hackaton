package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import java.math.BigDecimal;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
class DemoData implements ApplicationRunner {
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
        PetView mars = catalog.create(new CreatePet("Марс", Species.CAT, 18,
                "Спокойный рыжий кот. Ищет семью. Собираем на корм на месяц.",
                "Друг", new BigDecimal("30.00"), "Минск", null, Gender.MALE, null), null);
        ledger.donate(new CreateDonation(mars.id(), new BigDecimal("15.00"), null, true,
                "Тестовый взнос на корм"), "demo-mars-donation", null);
        ledger.spend(new CreateExpense(mars.id(), new BigDecimal("5.00"), "Корм для Марса",
                Category.FOOD, "Демонстрационный расход", null, null), "demo-mars-expense");
    }
}
