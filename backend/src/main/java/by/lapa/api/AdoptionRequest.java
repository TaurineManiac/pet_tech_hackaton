package by.lapa.api;

import by.lapa.api.ApiModels.InterestView;
import jakarta.persistence.*;

@Entity
@Table(name = "adoption_requests", uniqueConstraints =
        @UniqueConstraint(name = "uq_interest_key", columnNames = {"pet_id", "request_key"}))
class AdoptionRequest extends PetEntry {
    protected AdoptionRequest() {}

    AdoptionRequest(Pet pet, String key) {
        super(pet, key);
    }

    InterestView view() {
        return new InterestView(id, petId, createdAt);
    }
}
