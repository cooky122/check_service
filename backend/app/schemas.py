from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.alias_generators import to_camel

SeatStatus = Literal["available", "occupied", "away", "reported", "checking", "unavailable"]
CaseStatus = Literal[
    "received", "analyzed", "assigned", "checking", "in_progress", "completed", "no_action", "follow_up", "transferred"
]
Identifier = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Text100 = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
Text500 = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class Input(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class Location(Input):
    building_id: Identifier
    floor: Identifier
    detail: Identifier


class AttachmentsInput(Input):
    attachment_ids: list[Identifier] = Field(default_factory=list, max_length=3)

    @field_validator("attachment_ids")
    @classmethod
    def distinct_ids(cls, ids: list[str]) -> list[str]:
        if len(ids) != len(set(ids)):
            raise ValueError("같은 사진을 두 번 첨부할 수 없습니다.")
        return ids


class ReportFields(AttachmentsInput):
    user_id: Identifier
    report_type: Identifier
    location: Location
    description: Text500 = ""


class SeatDetails(Input):
    room_id: Identifier
    seat_id: Identifier
    seat_number: int = Field(ge=1)
    observed_absence: Text100 | None = None


class FacilityDetails(Input):
    facility_id: Text100 | None = None


class SeatDraft(ReportFields):
    category: Literal["SEAT_REPORT"]
    details: SeatDetails


class FacilityDraft(ReportFields):
    category: Literal["FACILITY_REPORT"]
    details: FacilityDetails


ReportDraft = Annotated[SeatDraft | FacilityDraft, Field(discriminator="category")]


class CaseResultInput(AttachmentsInput):
    outcome: Identifier
    note: Text500 = ""
    storage_location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None
    seat_status: SeatStatus | None = None


class StatusUpdate(Input):
    actor_id: Identifier
    status: CaseStatus
    result: CaseResultInput | None = None


class AssignmentUpdate(Input):
    staff_id: Identifier
    admin_id: Identifier


class SeatUpdate(Input):
    status: SeatStatus
    actor_id: Identifier
