package by.lapa.api;

import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface PetRepository extends JpaRepository<Pet, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Pet p where p.id = :id")
    Optional<Pet> lockById(@Param("id") long id);

    @Query("select p.id from Pet p where p.ownerId = :ownerId")
    List<Long> ownedIds(@Param("ownerId") long ownerId);

    // Separate aggregates prevent a donation from being counted once per expense or request.
    @Query("""
        select p as pet,
            (select sum(d.amount) from Donation d where d.pet = p) as collected,
            (select sum(e.amount) from Expense e where e.pet = p) as spent,
            (select count(a) from AdoptionRequest a where a.pet = p) as interests
        from Pet p
        where (:petId is null or p.id = :petId)
        order by p.id desc
        """)
    List<PetTotals> totals(@Param("petId") Long petId);

    interface PetTotals {
        Pet getPet();
        BigDecimal getCollected();
        BigDecimal getSpent();
        long getInterests();
    }
}

interface DonationRepository extends JpaRepository<Donation, Long> {
    Optional<Donation> findByPetIdAndRequestKey(Long petId, String requestKey);
    @Query("select d from Donation d where (:petId is null or d.petId = :petId) order by d.id desc")
    List<Donation> history(@Param("petId") Long petId);
}

interface ExpenseRepository extends JpaRepository<Expense, Long> {
    Optional<Expense> findByPetIdAndRequestKey(Long petId, String requestKey);
    @Query("select e from Expense e where (:petId is null or e.petId = :petId) order by e.spentAt desc, e.id desc")
    List<Expense> history(@Param("petId") Long petId);
}

interface AdoptionRequestRepository extends JpaRepository<AdoptionRequest, Long> {
    Optional<AdoptionRequest> findByPetIdAndRequestKey(Long petId, String requestKey);
}
