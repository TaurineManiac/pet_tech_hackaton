package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class LedgerService {
    record Result<T>(T value, boolean created) {}

    private final CatalogCache cache;
    private final PetService catalog;
    private final PetRepository pets;
    private final DonationRepository donations;
    private final ExpenseRepository expenses;
    private final AdoptionRequestRepository interests;

    LedgerService(PetService catalog, PetRepository pets, DonationRepository donations,
                  ExpenseRepository expenses, AdoptionRequestRepository interests, CatalogCache cache) {
        this.cache = cache;
        this.catalog = catalog;
        this.pets = pets;
        this.donations = donations;
        this.expenses = expenses;
        this.interests = interests;
    }

    // All writers lock the same pet before reading the remaining amount or reusing a key.
    // Concurrent requests for other pets can still proceed independently.
    private Pet lock(long petId, String key) {
        Inputs.checkKey(key);
        return pets.lockById(petId).orElseThrow(ApiProblem::petNotFound);
    }

    @Transactional
    public Result<DonationView> donate(CreateDonation input, String key, Long actorId) {
        Pet pet = lock(input.petId(), key);
        if (pet.ownerId != null && pet.ownerId.equals(actorId)) {
            throw Auth.forbidden("OWN_PET", "Нельзя пожертвовать своему питомцу.");
        }
        Donation next = new Donation(pet, key, input);
        if (key != null) {
            var existing = donations.findByPetIdAndRequestKey(pet.id, key);
            if (existing.isPresent()) {
                Donation old = existing.get();
                if (old.amount.compareTo(next.amount) != 0 || old.anonymous != next.anonymous
                        || !Objects.equals(old.donorName, next.donorName)
                        || !Objects.equals(old.comment, next.comment)) {
                    throw ApiProblem.keyConflict();
                }
                return new Result<>(old.view(), false);
            }
        }
        BigDecimal remaining = catalog.get(pet.id).remainingAmount();
        if (remaining.signum() == 0) {
            throw ApiProblem.conflict("FUNDRAISER_CLOSED", "Сбор уже закрыт.");
        }
        if (next.amount.compareTo(remaining) > 0) {
            throw ApiProblem.conflict("EXCEEDS_TARGET",
                    "До цели осталось " + remaining.toPlainString() + " BYN. Уменьшите сумму.");
        }
        cache.changed();
        return new Result<>(donations.save(next).view(), true);
    }

    @Transactional
    public Result<ExpenseView> spend(CreateExpense input, String key) {
        Pet pet = lock(input.petId(), key);
        Expense next = new Expense(pet, key, input);
        if (key != null) {
            var existing = expenses.findByPetIdAndRequestKey(pet.id, key);
            if (existing.isPresent()) {
                Expense old = existing.get();
                if (old.amount.compareTo(next.amount) != 0 || !old.title.equals(next.title)
                        || old.category != next.category || !Objects.equals(old.description, next.description)
                        || !Objects.equals(old.receiptUrl, next.receiptUrl)
                        || (input.spentAt() != null && !old.spentAt.equals(next.spentAt))) {
                    throw ApiProblem.keyConflict();
                }
                return new Result<>(old.view(), false);
            }
        }
        BigDecimal balance = catalog.get(pet.id).balance();
        if (next.amount.compareTo(balance) > 0) {
            throw ApiProblem.conflict("INSUFFICIENT_BALANCE",
                    "На балансе питомца только " + balance.toPlainString() + " BYN.");
        }
        cache.changed();
        return new Result<>(expenses.save(next).view(), true);
    }

    @Transactional
    public Result<InterestView> markInterest(long petId, String key) {
        Pet pet = lock(petId, key);
        if (key != null) {
            var existing = interests.findByPetIdAndRequestKey(petId, key);
            if (existing.isPresent()) return new Result<>(existing.get().view(), false);
        }
        cache.changed();
        return new Result<>(interests.save(new AdoptionRequest(pet, key)).view(), true);
    }

    public List<DonationView> donationHistory(Long petId) {
        checkPet(petId);
        return donations.history(petId).stream().map(Donation::view).toList();
    }

    public List<ExpenseView> expenseHistory(Long petId) {
        checkPet(petId);
        return expenses.history(petId).stream().map(Expense::view).toList();
    }

    private void checkPet(Long petId) {
        if (petId != null && !pets.existsById(petId)) throw ApiProblem.petNotFound();
    }

    @Transactional(readOnly = true, isolation = Isolation.SERIALIZABLE)
    public Report report() {
        List<PetView> rows = catalog.all();
        BigDecimal collected = rows.stream().map(PetView::collectedAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal spent = rows.stream().map(PetView::spentAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        long completed = rows.stream().filter(p -> p.status() == Status.COMPLETED).count();
        return new Report("BYN", collected, spent, collected.subtract(spent), completed, rows, expenseHistory(null));
    }
}
